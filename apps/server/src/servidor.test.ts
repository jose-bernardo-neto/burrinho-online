import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { MensagemCliente, MensagemServidor, RespostaCriarPartida } from '@burrinho/shared'
import { configTeste, montarApp } from './testes/auxiliares.ts'

// ── Servidor real numa porta livre ───────────────────────────────────────────

const { app, gestor } = montarApp()
let base = ''

beforeAll(() => {
  app.listen(0)
  base = `http://localhost:${app.server?.port}`
})

afterAll(async () => {
  gestor.encerrar()
  await app.stop()
})

async function criarPartida(extra = {}) {
  const r = await fetch(`${base}/api/partidas`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(configTeste(extra)),
  })
  return { status: r.status, corpo: (await r.json()) as RespostaCriarPartida }
}

async function partidaCriada() {
  const { corpo } = await criarPartida()
  if (!corpo.ok) throw new Error('falhou a criação')
  return corpo
}

/** Cliente WebSocket com fila de mensagens recebidas. */
async function ligar() {
  const ws = new WebSocket(`${base.replace('http', 'ws')}/ws`)
  const fila: MensagemServidor[] = []
  const espera: ((m: MensagemServidor) => void)[] = []

  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(String(ev.data)) as MensagemServidor
    const resolver = espera.shift()
    if (resolver) resolver(m)
    else fila.push(m)
  })
  await new Promise((ok, falha) => {
    ws.addEventListener('open', ok, { once: true })
    ws.addEventListener('error', falha, { once: true })
  })

  return {
    enviar: (m: MensagemCliente | Record<string, unknown> | string) =>
      ws.send(typeof m === 'string' ? m : JSON.stringify(m)),
    proxima: () =>
      new Promise<MensagemServidor>((resolver, falhar) => {
        const m = fila.shift()
        if (m) return resolver(m)
        const t = setTimeout(() => falhar(new Error('sem mensagem')), 2_000)
        espera.push((x) => {
          clearTimeout(t)
          resolver(x)
        })
      }),
    fechar: () => ws.close(),
  }
}

async function estado(cliente: Awaited<ReturnType<typeof ligar>>) {
  const m = await cliente.proxima()
  if (m.t !== 'estado') throw new Error(`esperava estado, recebi ${JSON.stringify(m)}`)
  return m
}

// ── HTTP ─────────────────────────────────────────────────────────────────────

describe('POST /api/partidas', () => {
  test('cria a partida (201)', async () => {
    const { status, corpo } = await criarPartida()
    expect(status).toBe(201)
    expect(corpo.ok).toBe(true)
  })

  test('erros de configuração (400)', async () => {
    const { status, corpo } = await criarPartida({ tema: 'planetas', jogadores: ['AA'] })
    expect(status).toBe(400)
    expect(corpo).toEqual({ ok: false, erros: ['JOGADORES_INSUFICIENTES', 'TEMA_INEXISTENTE'] })
  })

  test('corpo com forma errada (422)', async () => {
    const r = await fetch(`${base}/api/partidas`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ tema: 'paises' }),
    })
    expect(r.status).toBe(422)
  })
})

// ── WebSocket ────────────────────────────────────────────────────────────────

describe('WebSocket /ws', () => {
  test('entrar devolve o snapshot e as ações propagam-se', async () => {
    const { partidaId, token } = await partidaCriada()
    const cliente = await ligar()

    const antes = Date.now()
    cliente.enviar({ t: 'entrar', partidaId, token })
    const inicial = await estado(cliente)
    expect(inicial.partidaId).toBe(partidaId)
    expect(inicial.partida.fase).toBe('JOGADA')
    expect(inicial.agoraServidor).toBeGreaterThanOrEqual(antes)

    cliente.enviar({ t: 'letra', seq: inicial.partida.seq, letra: 'b', fechar: false })
    const depois = await estado(cliente)
    expect(depois.partida.mesa).toBe('B')
    expect(depois.partida.vez).toBe(1)
    cliente.fechar()
  })

  test('todos os clientes da partida recebem as mudanças (retoma após recarregar)', async () => {
    const { partidaId, token } = await partidaCriada()
    const a = await ligar()
    a.enviar({ t: 'entrar', partidaId, token })
    const inicial = await estado(a)
    a.enviar({ t: 'letra', seq: inicial.partida.seq, letra: 'P', fechar: false })
    await estado(a)

    // Uma "nova aba" entra e recebe o estado atual, com a mesa já preenchida.
    const b = await ligar()
    b.enviar({ t: 'entrar', partidaId, token })
    const retomado = await estado(b)
    expect(retomado.partida.mesa).toBe('P')

    b.enviar({ t: 'letra', seq: retomado.partida.seq, letra: 'E', fechar: false })
    expect((await estado(a)).partida.mesa).toBe('PE')
    expect((await estado(b)).partida.mesa).toBe('PE')
    a.fechar()
    b.fechar()
  })

  test('erros: mensagem inválida, sem entrar, token errado, seq antigo', async () => {
    const { partidaId, token } = await partidaCriada()
    const cliente = await ligar()

    cliente.enviar('lixo')
    expect(await cliente.proxima()).toEqual({ t: 'erro', codigo: 'MENSAGEM_INVALIDA' })

    cliente.enviar({ t: 'interrogar', seq: 1 })
    expect(await cliente.proxima()).toEqual({ t: 'erro', codigo: 'NAO_ENTROU' })

    cliente.enviar({ t: 'entrar', partidaId, token: 'errado' })
    expect(await cliente.proxima()).toEqual({ t: 'erro', codigo: 'NAO_AUTORIZADO' })

    cliente.enviar({ t: 'entrar', partidaId: 'nao-existe', token })
    expect(await cliente.proxima()).toEqual({ t: 'erro', codigo: 'PARTIDA_INEXISTENTE' })

    cliente.enviar({ t: 'entrar', partidaId, token })
    const { partida } = await estado(cliente)
    cliente.enviar({ t: 'letra', seq: partida.seq + 5, letra: 'A', fechar: false })
    expect(await cliente.proxima()).toEqual({ t: 'erro', codigo: 'SEQ_DESATUALIZADO' })
    cliente.enviar({ t: 'interrogar', seq: partida.seq })
    expect(await cliente.proxima()).toEqual({ t: 'erro', codigo: 'MESA_VAZIA' })
    cliente.fechar()
  })

  test('jogo de ponta a ponta: interrogação e continuar', async () => {
    const { partidaId, token } = await partidaCriada()
    const c = await ligar()
    c.enviar({ t: 'entrar', partidaId, token })
    let { partida } = await estado(c)

    for (const letra of ['B', 'R']) {
      c.enviar({ t: 'letra', seq: partida.seq, letra, fechar: false })
      partida = (await estado(c)).partida
    }
    c.enviar({ t: 'interrogar', seq: partida.seq })
    partida = (await estado(c)).partida
    expect(partida.interrogacao).toEqual({ interrogador: 2, interrogado: 1 })

    c.enviar({ t: 'responder', seq: partida.seq, palavra: 'Brasil' })
    partida = (await estado(c)).partida
    expect(partida.resultado?.tipo).toBe('INTERROGACAO_VALIDA')
    expect(partida.jogadores[2]?.penalizacoes).toBe(1)

    c.enviar({ t: 'continuar', seq: partida.seq })
    partida = (await estado(c)).partida
    expect(partida.fase).toBe('JOGADA')
    expect(partida.vez).toBe(2)
    c.fechar()
  })
})

// ── Estáticos ────────────────────────────────────────────────────────────────

describe('ficheiros estáticos da SPA', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'burrinho-spa-'))
  mkdirSync(join(pasta, 'assets'))
  writeFileSync(
    join(pasta, 'index.html'),
    `<!doctype html><title>SPA</title>
    <meta name="description" content="Descrição" />
    <meta property="og:title" content="Burrinho Online" />
    <meta
      property="og:description"
      content="Texto geral"
    />
    <meta property="og:url" content="/" />
    <meta property="og:image" content="/partilha.jpg" />`,
  )
  writeFileSync(join(pasta, 'assets', 'app-123.js'), 'console.log(1)')
  writeFileSync(join(pasta, 'sw.js'), '// sw')
  writeFileSync(join(pasta, 'manifest.webmanifest'), '{"name":"Burrinho Online"}')
  const { app: spa } = montarApp({ pastaEstaticos: pasta })
  const pedir = (caminho: string) => spa.handle(new Request(`http://localhost${caminho}`))

  afterAll(() => rmSync(pasta, { recursive: true, force: true }))

  test('cabeçalhos de segurança em todas as respostas (CSP incluída)', async () => {
    for (const caminho of ['/', '/api/saude', '/api/auth/get-session']) {
      const r = await pedir(caminho)
      expect(r.headers.get('content-security-policy')).toContain("script-src 'self'")
      expect(r.headers.get('x-frame-options')).toBe('DENY')
      // Sem HTTPS não se manda HSTS.
      expect(r.headers.get('strict-transport-security')).toBeNull()
    }
  })

  test('as rotas do Better Auth continuam a responder com a SPA montada', async () => {
    const r = await pedir('/api/auth/get-session')
    expect(r.status).toBe(200)
  })

  test('serve ficheiros existentes com cache longa para /assets', async () => {
    const r = await pedir('/assets/app-123.js')
    expect(await r.text()).toBe('console.log(1)')
    expect(r.headers.get('cache-control')).toContain('immutable')
  })

  test('PWA: service worker e manifest sem cache HTTP e com o tipo certo', async () => {
    const sw = await pedir('/sw.js')
    expect(sw.status).toBe(200)
    expect(sw.headers.get('cache-control')).toBe('no-cache')
    expect(sw.headers.get('content-type')).toContain('javascript')

    const manifest = await pedir('/manifest.webmanifest')
    expect(manifest.headers.get('cache-control')).toBe('no-cache')
    expect(manifest.headers.get('content-type')).toContain('application/manifest+json')
    expect(await manifest.json()).toEqual({ name: 'Burrinho Online' })
  })

  test('rotas desconhecidas devolvem o index.html', async () => {
    for (const caminho of ['/', '/partida/abc', '/assets/nao-existe.js', '/%2e%2e/package.json']) {
      expect(await (await pedir(caminho)).text()).toContain('<title>SPA</title>')
    }
  })

  test('metadados de partilha com URLs absolutos e texto próprio nos convites', async () => {
    const { configAuth } = montarApp()
    const base = configAuth.urlBase.replace(/\/$/, '')
    const inicio = await (await pedir('/')).text()
    expect(inicio).toContain(`<meta property="og:image" content="${base}/partilha.jpg" />`)
    expect(inicio).toContain(`<meta property="og:url" content="${base}/" />`)
    expect(inicio).toContain('content="Burrinho Online"')

    const convite = await pedir('/s/ABC234')
    expect(convite.headers.get('content-type')).toContain('text/html')
    const html = await convite.text()
    expect(html).toContain('<title>Foste convidado para jogar Burrinho · Burrinho Online</title>')
    expect(html).toContain('content="Foste convidado para jogar Burrinho"')
    expect(html).toContain('Entra na sala ABC234')
    expect(html).toContain(`content="${base}/s/ABC234"`)
    expect(html).not.toContain('Texto geral')

    // Um código inválido não entra no HTML.
    const estranho = await (await pedir('/s/%22%3E%3Cscript%3E')).text()
    expect(estranho).not.toContain('<script>')
    expect(estranho).toContain('content="Burrinho Online"')
  })

  test('a API continua a responder e /api desconhecido dá 404', async () => {
    expect(await (await pedir('/api/temas')).json()).toEqual([{ slug: 'paises', nome: 'Países' }])
    expect((await pedir('/api/nada')).status).toBe(404)
  })
})
