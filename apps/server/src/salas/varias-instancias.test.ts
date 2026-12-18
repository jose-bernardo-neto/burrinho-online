import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { EstadoPartida, MensagemServidor, RespostaSala } from '@burrinho/shared'
import { CaixaEmailMemoria } from '../adaptadores/email/memoria.ts'
import { armazenamentoRedis } from '../adaptadores/redis/armazenamento.ts'
import { abrirBase } from '../db/ligacao.ts'
import type { Armazenamento } from '../portas/armazenamento.ts'
import { montarApp, ORIGEM_TESTE } from '../testes/auxiliares.ts'
import { ClienteTeste, type ClienteWs, eEstado, eSala } from '../testes/cliente.ts'

/**
 * Duas instâncias do servidor (A e B) com o mesmo Redis e a mesma base: o
 * anfitrião usa A, o convidado usa B, e jogam a mesma partida.
 */
const REDIS = process.env.TEST_REDIS_URL

describe.skipIf(!REDIS)('várias instâncias com Redis', () => {
  const prefixo = `teste-${crypto.randomUUID()}`
  const db = abrirBase(':memory:')
  const caixa = new CaixaEmailMemoria()
  let instancias: {
    app: ReturnType<typeof montarApp>
    armazenamento: Armazenamento
    base: string
  }[] = []

  beforeAll(async () => {
    instancias = await Promise.all(
      [0, 1].map(async () => {
        const armazenamento = await armazenamentoRedis({
          url: REDIS as string,
          prefixo,
          inatividadeMs: 60_000,
        })
        const app = montarApp({ db, caixa, armazenamento })
        app.app.listen(0)
        return { app, armazenamento, base: `http://localhost:${app.app.server?.port}` }
      }),
    )
  })

  afterAll(async () => {
    for (const { app, armazenamento } of instancias) {
      app.gestor.encerrar()
      await app.app.stop(true)
      await armazenamento.fechar()
    }
  })

  const estado = (ws: ClienteWs, pred: (e: EstadoPartida) => boolean) =>
    ws.ultimaOuProxima((m) => eEstado(m) && pred(m.partida), 5000) as Promise<
      Extract<MensagemServidor, { t: 'estado' }>
    >

  test('lobby, início e jogadas atravessam as instâncias', async () => {
    const [a, b] = instancias as [(typeof instancias)[0], (typeof instancias)[0]]
    const anfitriao = new ClienteTeste(a.base, ORIGEM_TESTE)
    await anfitriao.registar('multi@teste.ao', 'Multi')
    const criada = await anfitriao.pedir<RespostaSala>('POST', '/api/salas', {
      tema: 'paises',
      exigirAcentos: false,
      tempoJogadaSeg: 30,
      tempoInterrogacaoSeg: 30,
      iniciais: 'MU',
    })
    if (!criada.corpo.ok) throw new Error(JSON.stringify(criada.corpo))
    const codigo = criada.corpo.sala.codigo

    const wsA = await anfitriao.ligarWs()
    wsA.enviar({ t: 'sala', codigo })
    await wsA.ultimaOuProxima(eSala)

    // O convidado nunca fala com A.
    const convidado = new ClienteTeste(b.base, ORIGEM_TESTE)
    await convidado.anonimo()
    const entrou = await convidado.pedir<RespostaSala>('POST', `/api/salas/${codigo}/entrar`, {
      iniciais: 'CB',
    })
    expect(entrou.corpo.ok).toBe(true)
    const wsB = await convidado.ligarWs()
    wsB.enviar({ t: 'sala', codigo })

    // A vê o convidado entrar e ficar ligado (aviso vindo de B pelo Redis).
    await wsA.ultimaOuProxima(
      (m) => eSala(m) && m.sala.jogadores.some((j) => j.iniciais === 'CB' && j.ligado),
      5000,
    )

    expect((await anfitriao.pedir('POST', `/api/salas/${codigo}/iniciar`)).status).toBe(200)
    const inicioB = await estado(wsB, (e) => e.fase === 'JOGADA')
    expect(inicioB.eu).toBe(1)

    wsA.enviar({ t: 'letra', seq: inicioB.partida.seq, letra: 'B', fechar: false })
    const depoisA = await estado(wsB, (e) => e.mesa === 'B')
    wsB.enviar({ t: 'letra', seq: depoisA.partida.seq, letra: 'R', fechar: false })
    await estado(wsA, (e) => e.mesa === 'BR' && e.vez === 0)

    wsA.fechar()
    wsB.fechar()
    // Deixa as instâncias tratarem o fecho (presenças no Redis) antes de desligar.
    await new Promise((ok) => setTimeout(ok, 150))
  })
})
