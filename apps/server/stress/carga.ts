/**
 * Teste de stress: N utilizadores simultâneos (100 por omissão) a jogar online.
 *
 *   bun run stress                      # servidor próprio num processo à parte
 *   STRESS_URL=http://host:3000 bun run stress   # contra um servidor já a correr
 *
 * Cada sala tem 1 anfitrião (conta com email) e convidados anónimos. Todos os
 * pedidos HTTP e ligações WebSocket são feitos ao mesmo tempo; depois os bots
 * jogam partidas completas, respeitando os turnos, até ao FIM.
 *
 * Variáveis: STRESS_UTILIZADORES (100), STRESS_POR_SALA (4), STRESS_P95_MS (250),
 * STRESS_PENSAR_MS (máx. de "tempo de pensar" por jogada, 150), STRESS_TIMEOUT_S (180).
 * Contra um servidor externo, este tem de ter AUTH_RATE_LIMIT=off (todos os
 * pedidos vêm do mesmo IP) e aceitar a origem STRESS_ORIGEM.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type {
  CodigoErroProtocolo,
  EstadoPartida,
  MensagemServidor,
  RespostaSala,
} from '@burrinho/shared'
import { ClienteTeste, type ClienteWs, eErro, eEstado, eSala } from '../src/testes/cliente.ts'

const num = (nome: string, padrao: number) => Number(process.env[nome] ?? padrao)
const UTILIZADORES = num('STRESS_UTILIZADORES', 100)
const POR_SALA = num('STRESS_POR_SALA', 4)
const P95_MAX_MS = num('STRESS_P95_MS', 250)
const PENSAR_MAX_MS = num('STRESS_PENSAR_MS', 150)
const TIMEOUT_MS = num('STRESS_TIMEOUT_S', 180) * 1000
const ORIGEM = process.env.STRESS_ORIGEM ?? 'http://localhost:5173'

if (UTILIZADORES % POR_SALA !== 0) {
  console.error('STRESS_UTILIZADORES tem de ser múltiplo de STRESS_POR_SALA')
  process.exit(2)
}
const SALAS = UTILIZADORES / POR_SALA

// ── Métricas ─────────────────────────────────────────────────────────────────

const tempos = new Map<string, number[]>()
const erros = new Map<string, number>()
const falhas: string[] = []

function medir(nome: string, ms: number) {
  const lista = tempos.get(nome) ?? []
  lista.push(ms)
  tempos.set(nome, lista)
}
const contarErro = (codigo: string) => erros.set(codigo, (erros.get(codigo) ?? 0) + 1)

async function cronometrar<T>(nome: string, fn: () => Promise<T>): Promise<T> {
  const t0 = performance.now()
  try {
    return await fn()
  } finally {
    medir(nome, performance.now() - t0)
  }
}

function percentil(ordenados: number[], p: number) {
  if (ordenados.length === 0) return 0
  const i = Math.min(ordenados.length - 1, Math.ceil((p / 100) * ordenados.length) - 1)
  return ordenados[Math.max(0, i)] ?? 0
}

// ── Servidor ─────────────────────────────────────────────────────────────────

interface Servidor {
  base: string
  parar: () => Promise<number | null>
}

async function arrancarServidor(): Promise<Servidor> {
  if (process.env.STRESS_URL) {
    return { base: process.env.STRESS_URL.replace(/\/$/, ''), parar: async () => null }
  }
  const pasta = mkdtempSync(join(tmpdir(), 'burrinho-stress-'))
  // process.execPath (e não "bun"): no Windows o "bun" do PATH pode ser um shim que
  // lança outro processo, e o SIGTERM só chegaria ao shim (o servidor ficava órfão).
  const proc = Bun.spawn([process.execPath, join(import.meta.dir, '../src/index.ts')], {
    env: {
      ...process.env,
      NODE_ENV: 'stress',
      PORT: '0',
      DATABASE_PATH: join(pasta, 'stress.db'),
      STATIC_DIR: join(pasta, 'sem-spa'),
      // Valor só para este teste (não é um segredo real).
      BETTER_AUTH_SECRET: 'segredo-do-teste-de-stress-com-32-caracteres-ou-mais',
      BETTER_AUTH_URL: ORIGEM,
      AUTH_RATE_LIMIT: 'off',
    },
    stdout: 'pipe',
    stderr: 'inherit',
  })

  // Lê o stdout até o servidor dizer em que porta ficou.
  const leitor = proc.stdout.getReader()
  const decoder = new TextDecoder()
  let texto = ''
  const limite = Date.now() + 30_000
  let porta: string | undefined
  while (!porta && Date.now() < limite) {
    const { value, done } = await leitor.read()
    if (done) break
    texto += decoder.decode(value)
    porta = texto.match(/a correr em http:\/\/localhost:(\d+)/)?.[1]
  }
  if (!porta) {
    proc.kill()
    throw new Error(`o servidor não arrancou:\n${texto}`)
  }
  // Continua a drenar o stdout (para o pipe não encher).
  void (async () => {
    while (!(await leitor.read()).done) {}
  })()

  return {
    base: `http://localhost:${porta}`,
    parar: async () => {
      proc.kill('SIGTERM')
      await proc.exited
      const rss = proc.resourceUsage()?.maxRSS ?? null
      try {
        rmSync(pasta, { recursive: true, force: true })
      } catch {
        // No Windows o SQLite pode demorar a largar o ficheiro: fica no tmp.
      }
      // maxRSS vem em KiB no Linux/macOS; no Windows o valor não é fiável.
      if (rss === null || process.platform === 'win32') return null
      return rss * 1024
    },
  }
}

// ── Bots ─────────────────────────────────────────────────────────────────────

const LETRAS = 'ABCDEFGHIJLMNOPRSTUV'
const aleatorio = <T>(lista: readonly T[]) => lista[Math.floor(Math.random() * lista.length)] as T
const dormir = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

interface Bot {
  nome: string
  http: ClienteTeste
  ws?: ClienteWs
  eu: number
}

/** Joga até ao FIM. Resolve com o número de ações enviadas. */
function jogar(bot: Bot, anfitriao: boolean): Promise<number> {
  const ws = bot.ws
  if (!ws) throw new Error('bot sem WebSocket')
  let ultimoSeq = -1
  let acoes = 0
  let pendente: { seq: number; t0: number } | null = null

  return new Promise((terminar, falhar) => {
    const agir = async (p: EstadoPartida) => {
      const seq = p.seq
      ultimoSeq = seq
      // Tempo de pensar: os jogadores reais não respondem em 0 ms.
      await dormir(Math.random() * PENSAR_MAX_MS)
      if (ws.fechado || ultimoSeq !== seq) return

      let mensagem: Parameters<ClienteWs['enviar']>[0] | null = null
      if (p.fase === 'JOGADA' && p.vez === bot.eu) {
        if (p.mesa.length > 0 && Math.random() < 0.25) mensagem = { t: 'interrogar', seq }
        else
          mensagem = { t: 'letra', seq, letra: aleatorio([...LETRAS]), fechar: Math.random() < 0.6 }
      } else if (p.fase === 'INTERROGACAO' && p.interrogacao?.interrogado === bot.eu) {
        const palavra = p.mesa.startsWith('B') && Math.random() < 0.5 ? 'Brasil' : 'Xptoland'
        mensagem = { t: 'responder', seq, palavra }
      } else if (p.fase === 'RESULTADO' && anfitriao) {
        mensagem = { t: 'continuar', seq }
      }
      if (!mensagem) return
      pendente = { seq, t0: performance.now() }
      acoes++
      ws.enviar(mensagem)
    }

    const aoMensagem = (m: MensagemServidor) => {
      if (eErro(m)) {
        contarErro(m.codigo)
        return
      }
      if (!eEstado(m)) return
      // A ordem dos turnos é a ordem de entrada no servidor (que é concorrente).
      if (typeof m.eu === 'number') bot.eu = m.eu
      const p = m.partida
      if (pendente && p.seq > pendente.seq) {
        medir('ação → estado (WS)', performance.now() - pendente.t0)
        pendente = null
      }
      if (p.fase === 'FIM') {
        terminar(acoes)
        return
      }
      if (p.seq !== ultimoSeq) void agir(p)
    }

    ws.ws.addEventListener('message', (ev) => aoMensagem(JSON.parse(String(ev.data))))
    ws.ws.addEventListener('close', (ev) =>
      falhar(new Error(`${bot.nome}: WS fechou (${ev.code})`)),
    )

    // O estado inicial pode já ter chegado antes de começarmos a ouvir.
    const ultimo = [...ws.recebidas].reverse().find(eEstado)
    if (ultimo) aoMensagem(ultimo)
  })
}

// ── Cenário ──────────────────────────────────────────────────────────────────

const iniciaisDe = (i: number) =>
  String.fromCharCode(65 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26))

async function principal() {
  const inicio = performance.now()
  const servidor = await arrancarServidor()
  console.log(
    `Servidor: ${servidor.base} · ${UTILIZADORES} utilizadores · ${SALAS} salas de ${POR_SALA}`,
  )
  const id = Date.now().toString(36)

  try {
    // 1) Sessões: anfitriões registam-se, convidados entram como anónimos (tudo ao mesmo tempo).
    const salas = Array.from({ length: SALAS }, (_, s) => ({
      codigo: '',
      bots: Array.from({ length: POR_SALA }, (_, j) => ({
        nome: `s${s}j${j}`,
        http: new ClienteTeste(servidor.base, ORIGEM),
        eu: j,
      })) as Bot[],
    }))
    const todos = salas.flatMap((s) => s.bots)

    await Promise.all(
      salas.flatMap((sala, s) =>
        sala.bots.map((bot, j) =>
          j === 0
            ? cronometrar('registo (email)', () =>
                bot.http.registar(`stress-${id}-${s}@exemplo.test`, `Stress ${s}`),
              )
            : cronometrar('sessão anónima', () => bot.http.anonimo()),
        ),
      ),
    )
    console.log(`✓ ${todos.length} sessões criadas`)

    // 2) Anfitriões criam as salas.
    await Promise.all(
      salas.map(async (sala) => {
        const host = sala.bots[0] as Bot
        const r = await cronometrar('criar sala', () =>
          host.http.pedir<RespostaSala>('POST', '/api/salas', {
            tema: 'paises',
            exigirAcentos: false,
            tempoJogadaSeg: 30,
            tempoInterrogacaoSeg: 30,
            iniciais: iniciaisDe(0),
          }),
        )
        if (!r.corpo.ok) throw new Error(`criar sala: ${JSON.stringify(r.corpo)}`)
        sala.codigo = r.corpo.sala.codigo
      }),
    )
    console.log(`✓ ${SALAS} salas criadas`)

    // 3) Toda a gente liga o WebSocket ao mesmo tempo; os convidados entram pelo código.
    await Promise.all(
      salas.flatMap((sala) =>
        sala.bots.map(async (bot, j) => {
          if (j > 0) {
            const r = await cronometrar('entrar na sala', () =>
              bot.http.pedir<RespostaSala>('POST', `/api/salas/${sala.codigo}/entrar`, {
                iniciais: iniciaisDe(j),
              }),
            )
            if (!r.corpo.ok) throw new Error(`entrar: ${JSON.stringify(r.corpo)}`)
          }
          bot.ws = await cronometrar('abrir WebSocket', () => bot.http.ligarWs())
          bot.ws.enviar({ t: 'sala', codigo: sala.codigo })
          await bot.ws.ultimaOuProxima(eSala, 10_000)
        }),
      ),
    )
    console.log(`✓ ${todos.length} WebSockets ligados ao mesmo tempo`)

    // Antes de começar, todos os lobbies têm de mostrar a sala cheia.
    await Promise.all(
      todos.map((bot) =>
        bot.ws?.ultimaOuProxima((m) => eSala(m) && m.sala.jogadores.length === POR_SALA, 10_000),
      ),
    )

    // 4) Os anfitriões começam todos ao mesmo tempo e os bots jogam até ao FIM.
    const partidas = Promise.all(
      salas.map(async (sala) => {
        const jogos = sala.bots.map((bot, j) => jogar(bot, j === 0))
        const host = sala.bots[0] as Bot
        const r = await cronometrar('iniciar partida', () =>
          host.http.pedir<RespostaSala>('POST', `/api/salas/${sala.codigo}/iniciar`),
        )
        if (!r.corpo.ok) throw new Error(`iniciar: ${JSON.stringify(r.corpo)}`)
        return Promise.all(jogos)
      }),
    )
    const tempoEsgotado = dormir(TIMEOUT_MS).then(() => {
      throw new Error(`tempo esgotado (${TIMEOUT_MS / 1000}s) antes de todas as partidas acabarem`)
    })
    const acoesPorSala = await Promise.race([partidas, tempoEsgotado])
    const totalAcoes = acoesPorSala.flat().reduce((a, b) => a + b, 0)
    console.log(`✓ ${SALAS} partidas jogadas até ao fim (${totalAcoes} ações)`)

    // Ninguém foi desligado pelo servidor.
    const desligados = todos.filter((b) => b.ws?.fechado).length
    if (desligados > 0) falhas.push(`${desligados} WebSocket(s) fechados pelo servidor`)
    for (const bot of todos) bot.ws?.fechar()
  } catch (e) {
    falhas.push(e instanceof Error ? e.message : String(e))
  }

  const rss = await servidor.parar()
  relatorio(performance.now() - inicio, rss)
}

function relatorio(duracaoMs: number, rss: number | null) {
  console.log('\nLatências (ms)')
  const linhas = [...tempos].map(([nome, lista]) => {
    const o = [...lista].sort((a, b) => a - b)
    return {
      operação: nome,
      n: o.length,
      p50: +percentil(o, 50).toFixed(1),
      p95: +percentil(o, 95).toFixed(1),
      p99: +percentil(o, 99).toFixed(1),
      máx: +(o.at(-1) ?? 0).toFixed(1),
    }
  })
  console.table(linhas)

  // Com um único jogador a agir por turno não devia haver nenhum erro de protocolo.
  const inesperados = [...erros].filter(([c]) => (c as CodigoErroProtocolo) !== 'SEQ_DESATUALIZADO')
  if (erros.size > 0) console.log('Erros de protocolo:', Object.fromEntries(erros))
  for (const [codigo, n] of inesperados) falhas.push(`${n} erro(s) ${codigo}`)

  const acoes = linhas.find((l) => l.operação === 'ação → estado (WS)')
  if (!acoes) falhas.push('nenhuma ação medida')
  else if (acoes.p95 > P95_MAX_MS) falhas.push(`p95 das ações ${acoes.p95} ms > ${P95_MAX_MS} ms`)

  if (rss !== null) console.log(`Memória máxima do servidor: ${(rss / 1024 / 1024).toFixed(0)} MiB`)
  console.log(`Duração: ${(duracaoMs / 1000).toFixed(1)} s`)

  if (falhas.length > 0) {
    console.error(`\n✗ FALHOU:\n  - ${falhas.join('\n  - ')}`)
    process.exit(1)
  }
  console.log(`\n✓ OK: ${UTILIZADORES} utilizadores simultâneos sem erros (p95 ≤ ${P95_MAX_MS} ms)`)
  process.exit(0)
}

await principal()
