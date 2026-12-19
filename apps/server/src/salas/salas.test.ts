import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type {
  EstadoPartida,
  MensagemServidor,
  RespostaMinhasSalas,
  RespostaSala,
} from '@burrinho/shared'
import { montarApp, ORIGEM_TESTE } from '../testes/auxiliares.ts'
import { ClienteTeste, type ClienteWs, eErro, eEstado, eSala } from '../testes/cliente.ts'

// ── Servidor real numa porta livre ───────────────────────────────────────────

const { app, gestor, caixa } = montarApp()
let base = ''
let n = 0

beforeAll(() => {
  app.listen(0)
  base = `http://localhost:${app.server?.port}`
})
afterAll(async () => {
  gestor.encerrar()
  await app.stop(true)
})

const cliente = () => new ClienteTeste(base, ORIGEM_TESTE)

async function anfitriao() {
  const c = cliente()
  n++
  await c.registar(`anfitriao${n}@teste.ao`, `Anfitrião ${n}`)
  return c
}

async function convidado() {
  const c = cliente()
  await c.anonimo()
  return c
}

const regras = {
  tema: 'paises',
  exigirAcentos: false,
  tempoJogadaSeg: 15,
  tempoInterrogacaoSeg: 20,
}

async function criarSala(c: ClienteTeste, iniciais = 'AN') {
  const r = await c.pedir<RespostaSala>('POST', '/api/salas', { ...regras, iniciais })
  if (!r.corpo.ok) throw new Error(`criar sala falhou: ${JSON.stringify(r.corpo)}`)
  return r.corpo.sala.codigo
}

const estadoDe = async (ws: ClienteWs, pred: (e: EstadoPartida) => boolean = () => true) => {
  const m = await ws.ultimaOuProxima((x) => eEstado(x) && pred(x.partida))
  return m as Extract<MensagemServidor, { t: 'estado' }>
}

// ── Contas ───────────────────────────────────────────────────────────────────

describe('contas (Better Auth)', () => {
  test('registo envia o email de confirmação e só dá sessão depois de confirmar', async () => {
    const c = cliente()
    const r = await c.registar('nova@teste.ao', 'Nova', 'palavra-passe-1', false)
    expect(r.status).toBe(200)
    expect(c.cookie).not.toContain('session_token=')
    const link = await c.ultimoLink('nova@teste.ao')
    expect(link).toContain('/api/auth/verify-email?token=')

    // Antes de confirmar não entra (e o link é reenviado).
    const antes = await cliente().entrarComEmail('nova@teste.ao')
    expect(antes.status).toBe(403)
    expect(caixa.listar('nova@teste.ao')).toHaveLength(2)

    await c.confirmarEmail('nova@teste.ao')
    expect(c.cookie).toContain('better-auth.session_token=')
    const sessao = await c.pedir<{ user: { email: string; emailVerified: boolean } }>(
      'GET',
      '/api/auth/get-session',
    )
    expect(sessao.corpo.user).toMatchObject({ email: 'nova@teste.ao', emailVerified: true })
    expect((await cliente().entrarComEmail('nova@teste.ao')).status).toBe(200)
  })

  test('sem caixa de desenvolvimento (produção) não há /api/dev/emails', async () => {
    const { criarApp } = await import('../app.ts')
    const outra = montarApp()
    const producao = criarApp({
      temas: new Map(),
      gestor: outra.gestor,
      salas: outra.salas,
      auth: outra.auth,
      configAuth: outra.configAuth,
      contadores: outra.armazenamento.contadores,
    })
    const r = await producao.handle(new Request('http://localhost/api/dev/emails'))
    expect(r.status).toBe(404)
  })

  test('login com palavra-passe errada falha', async () => {
    const c = cliente()
    await c.registar('certa@teste.ao', 'Certa')
    const outro = cliente()
    expect((await outro.entrarComEmail('certa@teste.ao', 'errada-123')).status).toBe(401)
    expect((await outro.entrarComEmail('certa@teste.ao')).status).toBe(200)
  })

  test('palavra-passe curta é recusada', async () => {
    const r = await cliente().pedir('POST', '/api/auth/sign-up/email', {
      email: 'curta@teste.ao',
      name: 'Curta',
      password: '123',
    })
    expect(r.status).toBe(400)
  })

  test('pedidos de outra origem são recusados', async () => {
    const c = new ClienteTeste(base, 'https://site-malicioso.example')
    const r = await c.pedir('POST', '/api/auth/sign-up/email', {
      email: 'x@teste.ao',
      name: 'X',
      password: 'palavra-passe-1',
    })
    expect(r.status).toBe(403)
  })

  test('GET /api/config lista os logins sociais configurados', async () => {
    const r = await cliente().pedir<{ sociais: string[] }>('GET', '/api/config')
    expect(r.corpo.sociais).toEqual([])
    const { app: comSociais } = montarApp({
      configAuth: { google: { clientId: 'g', clientSecret: 's' }, facebook: null },
    })
    const r2 = await comSociais.handle(new Request('http://localhost/api/config'))
    expect(await r2.json()).toEqual({ sociais: ['google'] })
  })
})

describe('rate limit das contas', () => {
  test('mudar X-Forwarded-For não contorna o limite de tentativas de login', async () => {
    const outra = montarApp({ configAuth: { limitarTaxa: true } })
    outra.app.listen(0)
    try {
      const url = `http://localhost:${outra.app.server?.port}/api/auth/sign-in/email`
      const estados: number[] = []
      for (let i = 0; i < 12; i++) {
        const r = await fetch(url, {
          method: 'POST',
          headers: {
            origin: ORIGEM_TESTE,
            'content-type': 'application/json',
            'x-forwarded-for': `10.0.0.${i}`,
            'x-burrinho-ip-cliente': `10.0.1.${i}`,
          },
          body: JSON.stringify({ email: 'ninguem@teste.ao', password: 'qualquer-coisa' }),
        })
        estados.push(r.status)
      }
      expect(estados.slice(0, 10).every((s) => s === 401)).toBe(true)
      expect(estados.slice(10)).toEqual([429, 429])
    } finally {
      outra.gestor.encerrar()
      await outra.app.stop(true)
    }
  })
})

describe('rate limit atrás de um proxy', () => {
  const tentativas = async (configAuth: Parameters<typeof montarApp>[0]) => {
    const outra = montarApp(configAuth)
    outra.app.listen(0)
    try {
      const url = `http://localhost:${outra.app.server?.port}/api/auth/sign-in/email`
      const estados: number[] = []
      for (let i = 0; i < 12; i++) {
        const r = await fetch(url, {
          method: 'POST',
          headers: {
            origin: ORIGEM_TESTE,
            'content-type': 'application/json',
            'x-forwarded-for': `198.51.100.${i}`,
          },
          body: JSON.stringify({ email: 'ninguem@teste.ao', password: 'qualquer-coisa' }),
        })
        estados.push(r.status)
      }
      return estados
    } finally {
      outra.gestor.encerrar()
      await outra.app.stop(true)
    }
  }

  test('proxy confiável: cada cliente real tem o seu limite', async () => {
    const estados = await tentativas({
      configAuth: { limitarTaxa: true, cabecalhoIp: 'x-forwarded-for' },
    })
    expect(estados.every((s) => s === 401)).toBe(true)
  })

  test('quem não está na lista de proxies não escolhe o IP', async () => {
    const estados = await tentativas({
      configAuth: {
        limitarTaxa: true,
        cabecalhoIp: 'x-forwarded-for',
        proxiesConfiaveis: ['10.0.0.0/8'],
      },
    })
    expect(estados.slice(10)).toEqual([429, 429])
  })
})

describe('rate limit das rotas de jogo', () => {
  test('limita por IP criar partidas e consultar códigos de sala (429)', async () => {
    const regra = { janelaMs: 60_000, max: 3 }
    const outra = montarApp({
      regrasLimite: { criarPartida: regra, verSala: regra, mutarSala: regra },
    })
    outra.app.listen(0)
    try {
      const base = `http://localhost:${outra.app.server?.port}`
      const pedir = (caminho: string, metodo = 'GET', corpo?: unknown) =>
        fetch(`${base}${caminho}`, {
          method: metodo,
          headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.9.${n++}.1` },
          body: corpo === undefined ? undefined : JSON.stringify(corpo),
        }).then((r) => r.status)

      const ver: number[] = []
      for (let i = 0; i < 5; i++) ver.push(await pedir('/api/salas/ABCDEF'))
      expect(ver).toEqual([404, 404, 404, 429, 429])

      const criar: number[] = []
      const config = { ...regras, jogadores: ['AA', 'BB'] }
      for (let i = 0; i < 4; i++) criar.push(await pedir('/api/partidas', 'POST', config))
      expect(criar).toEqual([201, 201, 201, 429])
    } finally {
      outra.gestor.encerrar()
      await outra.app.stop(true)
    }
  })
})

// ── Salas por HTTP ───────────────────────────────────────────────────────────

describe('salas: criar e entrar', () => {
  test('sem sessão não se cria sala', async () => {
    const r = await cliente().pedir<RespostaSala>('POST', '/api/salas', {
      ...regras,
      iniciais: 'AA',
    })
    expect(r.status).toBe(401)
  })

  test('convidado anónimo não pode criar sala', async () => {
    const c = await convidado()
    const r = await c.pedir<RespostaSala>('POST', '/api/salas', { ...regras, iniciais: 'AA' })
    expect(r.status).toBe(403)
    expect(r.corpo).toMatchObject({ ok: false, erro: 'CONTA_NECESSARIA' })
  })

  test('regras inválidas são recusadas', async () => {
    const c = await anfitriao()
    const r = await c.pedir<RespostaSala>('POST', '/api/salas', {
      ...regras,
      tema: 'planetas',
      iniciais: 'AA',
    })
    expect(r.status).toBe(400)
    expect(r.corpo).toMatchObject({ erro: 'REGRAS_INVALIDAS', detalhes: ['TEMA_INEXISTENTE'] })
  })

  test('anfitrião cria; convidado vê o resumo, entra e fica com índice', async () => {
    const a = await anfitriao()
    const codigo = await criarSala(a)
    expect(codigo).toMatch(/^[A-HJ-NP-Z2-9]{6}$/)

    const g = await convidado()
    const vista = await g.pedir<RespostaSala>('GET', `/api/salas/${codigo.toLowerCase()}`)
    expect(vista.corpo).toMatchObject({ ok: true, eu: null })

    const r = await g.pedir<RespostaSala>('POST', `/api/salas/${codigo}/entrar`, { iniciais: 'cv' })
    expect(r.corpo).toMatchObject({ ok: true, eu: 1 })
    if (!r.corpo.ok) return
    expect(r.corpo.sala.jogadores.map((j) => [j.iniciais, j.anfitriao, j.convidado])).toEqual([
      ['AN', true, false],
      ['CV', false, true],
    ])
  })

  test('as minhas salas: lista só as do anfitrião e só ele as encerra', async () => {
    const a = await anfitriao()
    const c1 = await criarSala(a, 'AN')
    const c2 = await criarSala(a, 'AN')
    const g = await convidado()
    await g.pedir('POST', `/api/salas/${c1}/entrar`, { iniciais: 'CV' })

    const lista = await a.pedir<RespostaMinhasSalas>('GET', '/api/salas/minhas')
    expect(lista.status).toBe(200)
    if (!lista.corpo.ok) throw new Error('lista falhou')
    expect(lista.corpo.salas.map((s) => s.codigo).sort()).toEqual([c1, c2].sort())
    expect(lista.corpo.maximo).toBeGreaterThan(0)
    // O convidado entrou numa sala, mas não é anfitrião de nenhuma.
    const doConvidado = await g.pedir<RespostaMinhasSalas>('GET', '/api/salas/minhas')
    expect(doConvidado.corpo).toEqual({ ok: true, salas: [], maximo: lista.corpo.maximo })
    expect((await cliente().pedir('GET', '/api/salas/minhas')).status).toBe(401)

    expect((await g.pedir('POST', `/api/salas/${c1}/encerrar`)).status).toBe(403)
    const fechou = await a.pedir('POST', `/api/salas/${c1}/encerrar`)
    expect(fechou.corpo).toEqual({ ok: true })
    expect((await g.pedir('GET', `/api/salas/${c1}`)).status).toBe(404)
    expect((await a.pedir('POST', `/api/salas/${c1}/encerrar`)).status).toBe(404)

    const depois = await a.pedir<RespostaMinhasSalas>('GET', '/api/salas/minhas')
    expect(depois.corpo.ok && depois.corpo.salas.map((s) => s.codigo)).toEqual([c2])
  })

  test('iniciais repetidas, sala inexistente e entrada repetida', async () => {
    const a = await anfitriao()
    const codigo = await criarSala(a)
    const g = await convidado()
    const rep = await g.pedir<RespostaSala>('POST', `/api/salas/${codigo}/entrar`, {
      iniciais: 'AN',
    })
    expect(rep.status).toBe(409)
    expect((await g.pedir('POST', '/api/salas/ZZZZZZ/entrar', { iniciais: 'GG' })).status).toBe(404)
    await g.pedir('POST', `/api/salas/${codigo}/entrar`, { iniciais: 'GG' })
    const outra = await g.pedir<RespostaSala>('POST', `/api/salas/${codigo}/entrar`, {
      iniciais: 'HH',
    })
    // Já era membro: mantém as iniciais originais.
    expect(outra.corpo.ok && outra.corpo.sala.jogadores.map((j) => j.iniciais)).toEqual([
      'AN',
      'GG',
    ])
  })

  test('só o anfitrião expulsa e começa; é preciso pelo menos 2', async () => {
    const a = await anfitriao()
    const codigo = await criarSala(a)
    expect((await a.pedir('POST', `/api/salas/${codigo}/iniciar`)).status).toBe(400)

    const g = await convidado()
    await g.pedir('POST', `/api/salas/${codigo}/entrar`, { iniciais: 'GG' })
    expect((await g.pedir('POST', `/api/salas/${codigo}/iniciar`)).status).toBe(403)
    expect(
      (await g.pedir('POST', `/api/salas/${codigo}/expulsar`, { iniciais: 'AN' })).status,
    ).toBe(403)

    const exp = await a.pedir<RespostaSala>('POST', `/api/salas/${codigo}/expulsar`, {
      iniciais: 'GG',
    })
    expect(exp.corpo.ok && exp.corpo.sala.jogadores).toHaveLength(1)

    await g.pedir('POST', `/api/salas/${codigo}/entrar`, { iniciais: 'GG' })
    const ini = await a.pedir<RespostaSala>('POST', `/api/salas/${codigo}/iniciar`)
    expect(ini.corpo).toMatchObject({ ok: true, sala: { estado: 'JOGO' } })

    const tarde = await convidado()
    const r = await tarde.pedir('POST', `/api/salas/${codigo}/entrar`, { iniciais: 'TT' })
    expect(r.status).toBe(409)
  })

  test('convidado que cria conta mantém o lugar na sala', async () => {
    const a = await anfitriao()
    const codigo = await criarSala(a)
    const g = await convidado()
    await g.pedir('POST', `/api/salas/${codigo}/entrar`, { iniciais: 'GG' })
    await g.registar('convertido@teste.ao', 'Convertido')
    const r = await g.pedir<RespostaSala>('GET', `/api/salas/${codigo}`)
    expect(r.corpo).toMatchObject({ ok: true, eu: 1 })
    expect(r.corpo.ok && r.corpo.sala.jogadores[1]).toMatchObject({
      iniciais: 'GG',
      convidado: false,
    })
  })

  test('cada conta tem no máximo 3 salas abertas', async () => {
    const a = await anfitriao()
    for (let i = 0; i < 3; i++) await criarSala(a)
    const r = await a.pedir<RespostaSala>('POST', '/api/salas', { ...regras, iniciais: 'AN' })
    expect(r.status).toBe(429)
  })
})

// ── Salas por WebSocket ──────────────────────────────────────────────────────

describe('salas: lobby e jogo por WebSocket', () => {
  test('WebSocket de outra origem é recusado no upgrade', async () => {
    const a = await anfitriao()
    await expect(a.ligarWs({ origem: 'https://site-malicioso.example' })).rejects.toThrow()
  })

  test('subscrever sem sessão ou sem ser membro dá erro', async () => {
    const a = await anfitriao()
    const codigo = await criarSala(a)

    const semSessao = await cliente().ligarWs()
    semSessao.enviar({ t: 'sala', codigo })
    expect(await semSessao.esperar(eErro)).toEqual({ t: 'erro', codigo: 'SEM_SESSAO' })

    const estranho = await (await convidado()).ligarWs()
    estranho.enviar({ t: 'sala', codigo })
    expect(await estranho.esperar(eErro)).toEqual({ t: 'erro', codigo: 'NAO_ESTA_NA_SALA' })
    semSessao.fechar()
    estranho.fechar()
  })

  test('o lobby atualiza ao vivo e a partida começa para todos', async () => {
    const a = await anfitriao()
    const codigo = await criarSala(a)
    const wsA = await a.ligarWs()
    wsA.enviar({ t: 'sala', codigo })
    const inicial = await wsA.esperar(eSala)
    expect(inicial).toMatchObject({ t: 'sala', eu: 0 })

    const g = await convidado()
    await g.pedir('POST', `/api/salas/${codigo}/entrar`, { iniciais: 'GG' })
    const comConvidado = await wsA.ultimaOuProxima((m) => eSala(m) && m.sala.jogadores.length === 2)
    expect(eSala(comConvidado) && comConvidado.sala.jogadores[1]?.ligado).toBe(false)

    const wsG = await g.ligarWs()
    wsG.enviar({ t: 'sala', codigo })
    await wsA.ultimaOuProxima(
      (m) => eSala(m) && m.sala.jogadores.length === 2 && m.sala.jogadores.every((j) => j.ligado),
    )

    await a.pedir('POST', `/api/salas/${codigo}/iniciar`)
    const [eA, eG] = await Promise.all([estadoDe(wsA), estadoDe(wsG)])
    expect(eA.eu).toBe(0)
    expect(eG.eu).toBe(1)
    expect(eA.partida.jogadores.map((j) => j.iniciais)).toEqual(['AN', 'GG'])
    wsA.fechar()
    wsG.fechar()
  })

  test('cada jogador só joga na sua vez; só o interrogado responde', async () => {
    const a = await anfitriao()
    const codigo = await criarSala(a)
    const g = await convidado()
    await g.pedir('POST', `/api/salas/${codigo}/entrar`, { iniciais: 'GG' })
    const [wsA, wsG] = await Promise.all([a.ligarWs(), g.ligarWs()])
    wsA.enviar({ t: 'sala', codigo })
    wsG.enviar({ t: 'sala', codigo })
    await Promise.all([wsA.esperar(eSala), wsG.esperar(eSala)])
    await a.pedir('POST', `/api/salas/${codigo}/iniciar`)

    let e = (await estadoDe(wsA)).partida
    expect(e.vez).toBe(0)

    // O convidado tenta jogar fora da vez.
    wsG.enviar({ t: 'letra', seq: e.seq, letra: 'B', fechar: false })
    expect(await wsG.esperar(eErro)).toEqual({ t: 'erro', codigo: 'NAO_E_A_TUA_VEZ' })

    // O anfitrião joga B; agora é a vez do convidado.
    wsA.enviar({ t: 'letra', seq: e.seq, letra: 'B', fechar: false })
    e = (await estadoDe(wsG, (p) => p.mesa === 'B')).partida
    expect(e.vez).toBe(1)

    // O anfitrião já não pode interrogar; o convidado pode.
    wsA.enviar({ t: 'interrogar', seq: e.seq })
    expect(await wsA.esperar(eErro)).toEqual({ t: 'erro', codigo: 'NAO_E_A_TUA_VEZ' })
    wsG.enviar({ t: 'interrogar', seq: e.seq })
    e = (await estadoDe(wsA, (p) => p.fase === 'INTERROGACAO')).partida
    expect(e.interrogacao).toEqual({ interrogador: 1, interrogado: 0 })

    // Só o interrogado (anfitrião) responde.
    wsG.enviar({ t: 'responder', seq: e.seq, palavra: 'Brasil' })
    expect(await wsG.esperar(eErro)).toEqual({ t: 'erro', codigo: 'NAO_E_A_TUA_VEZ' })
    wsA.enviar({ t: 'responder', seq: e.seq, palavra: 'Brasil' })
    e = (await estadoDe(wsG, (p) => p.fase === 'RESULTADO')).partida
    expect(e.resultado?.tipo).toBe('INTERROGACAO_VALIDA')

    // Qualquer jogador continua.
    wsG.enviar({ t: 'continuar', seq: e.seq })
    e = (await estadoDe(wsA, (p) => p.fase === 'JOGADA' && p.seq > e.seq)).partida
    expect(e.mesa).toBe('')
    wsA.fechar()
    wsG.fechar()
  })

  test('o token da partida local não abre partidas de salas', async () => {
    const a = await anfitriao()
    const codigo = await criarSala(a)
    const g = await convidado()
    await g.pedir('POST', `/api/salas/${codigo}/entrar`, { iniciais: 'GG' })
    const ini = await a.pedir<RespostaSala>('POST', `/api/salas/${codigo}/iniciar`)
    const partidaId = ini.corpo.ok ? ini.corpo.sala.partidaId : null
    const ws = await cliente().ligarWs()
    ws.enviar({ t: 'entrar', partidaId, token: 'adivinha' })
    expect(await ws.esperar(eErro)).toEqual({ t: 'erro', codigo: 'NAO_AUTORIZADO' })
    ws.fechar()
  })

  test('mensagens em excesso são recusadas e depois a ligação fecha', async () => {
    const ws = await cliente().ligarWs()
    for (let i = 0; i < 30; i++) ws.enviar({ t: 'continuar', seq: 0 })
    await ws.esperar((m) => eErro(m) && m.codigo === 'DEMASIADAS_MENSAGENS')
    for (let i = 0; i < 120; i++) ws.enviar({ t: 'continuar', seq: 0 })
    await Bun.sleep(200)
    expect(ws.fechado).toBe(true)
  })
})
