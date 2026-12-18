import { describe, expect, test } from 'bun:test'
import type { EstadoPartida } from '@burrinho/shared'
import { BarramentoMemoria, ColecaoMemoria } from '../adaptadores/memoria/armazenamento.ts'
import { assentar, configTeste, temasTeste, tempoFalso } from '../testes/auxiliares.ts'
import { type DadosPartida, GestorPartidas, INATIVIDADE_MAX_MS } from './gestor.ts'

const T0 = 1_000_000

function preparar() {
  const tempo = tempoFalso(T0)
  const gestor = new GestorPartidas({
    temas: temasTeste(),
    relogio: tempo.relogio,
    agendador: tempo.agendador,
  })
  return { tempo, gestor }
}

async function criada(gestor: GestorPartidas, extra = {}) {
  const r = await gestor.criar(configTeste(extra))
  if (!r.ok) throw new Error(r.erros.join())
  return r
}

const seqDe = async (gestor: GestorPartidas, id: string) => (await gestor.estado(id))?.seq ?? -1

describe('criar', () => {
  test('cria a partida com id e token distintos', async () => {
    const { gestor } = preparar()
    const a = await criada(gestor)
    const b = await criada(gestor)
    expect(a.partidaId).not.toBe(b.partidaId)
    expect(a.token).not.toBe(b.token)
    expect(a.token.length).toBeGreaterThanOrEqual(32)
    expect((await gestor.estado(a.partidaId))?.fase).toBe('JOGADA')
    expect(await gestor.total()).toBe(2)
  })

  test('rejeita tema inexistente e erros de configuração', async () => {
    const { gestor } = preparar()
    expect(await gestor.criar(configTeste({ tema: 'planetas' }))).toEqual({
      ok: false,
      erros: ['TEMA_INEXISTENTE'],
    })
    expect(await gestor.criar(configTeste({ tema: 'planetas', jogadores: ['AA'] }))).toEqual({
      ok: false,
      erros: ['JOGADORES_INSUFICIENTES', 'TEMA_INEXISTENTE'],
    })
    expect(await gestor.criar(configTeste({ tema: ' ' }))).toEqual({
      ok: false,
      erros: ['TEMA_VAZIO'],
    })
    expect(await gestor.total()).toBe(0)
  })
})

describe('aceder', () => {
  test('valida id e token', async () => {
    const { gestor } = preparar()
    const { partidaId, token } = await criada(gestor)
    expect(await gestor.aceder(partidaId, token)).toEqual({ ok: true })
    expect(await gestor.aceder(partidaId, `${token}x`)).toEqual({
      ok: false,
      erro: 'NAO_AUTORIZADO',
    })
    expect(await gestor.aceder(partidaId, '')).toEqual({ ok: false, erro: 'NAO_AUTORIZADO' })
    expect(await gestor.aceder('nao-existe', token)).toEqual({
      ok: false,
      erro: 'PARTIDA_INEXISTENTE',
    })
  })
})

describe('executar e ouvintes', () => {
  test('aplica a ação e avisa os ouvintes; erros não avisam', async () => {
    const { gestor } = preparar()
    const { partidaId } = await criada(gestor)
    const recebidos: EstadoPartida[] = []
    const cancelar = await gestor.subscrever(partidaId, (e) => recebidos.push(e))

    const r = await gestor.executar(partidaId, {
      tipo: 'JOGAR_LETRA',
      seq: 1,
      letra: 'B',
      fechar: false,
    })
    expect(r.ok).toBe(true)
    await assentar()
    expect(recebidos.map((e) => e.mesa)).toEqual(['B'])

    expect(await gestor.executar(partidaId, { tipo: 'INTERROGAR', seq: 1 })).toEqual({
      ok: false,
      erro: 'SEQ_DESATUALIZADO',
    })
    await assentar()
    expect(recebidos).toHaveLength(1)

    cancelar?.()
    await gestor.executar(partidaId, { tipo: 'JOGAR_LETRA', seq: 2, letra: 'R', fechar: false })
    await assentar()
    expect(recebidos).toHaveLength(1)
  })

  test('um ouvinte com erro não impede os outros', async () => {
    const { gestor } = preparar()
    const { partidaId } = await criada(gestor)
    let chamado = false
    await gestor.subscrever(partidaId, () => {
      throw new Error('falhou')
    })
    await gestor.subscrever(partidaId, () => {
      chamado = true
    })
    const erroOriginal = console.error
    console.error = () => {}
    try {
      await gestor.executar(partidaId, { tipo: 'JOGAR_LETRA', seq: 1, letra: 'B', fechar: false })
      await assentar()
    } finally {
      console.error = erroOriginal
    }
    expect(chamado).toBe(true)
  })

  test('partida inexistente', async () => {
    const { gestor } = preparar()
    expect(await gestor.executar('x', { tipo: 'CONTINUAR', seq: 1 })).toEqual({
      ok: false,
      erro: 'PARTIDA_INEXISTENTE',
    })
    expect(await gestor.subscrever('x', () => {})).toBeNull()
  })
})

describe('temporizadores', () => {
  test('agenda o prazo da jogada e reagenda a cada letra', async () => {
    const { tempo, gestor } = preparar()
    const { partidaId } = await criada(gestor)
    expect(tempo.pendentes()).toEqual([T0 + 15_000])

    tempo.avancar(2_000)
    await gestor.executar(partidaId, { tipo: 'JOGAR_LETRA', seq: 1, letra: 'B', fechar: false })
    expect(tempo.pendentes()).toEqual([T0 + 17_000])
  })

  test('dispara TEMPO_ESGOTADO no prazo e avisa os ouvintes', async () => {
    const { tempo, gestor } = preparar()
    const { partidaId } = await criada(gestor)
    const fases: string[] = []
    await gestor.subscrever(partidaId, (e) => fases.push(e.fase))

    tempo.avancar(14_999)
    await assentar()
    expect((await gestor.estado(partidaId))?.fase).toBe('JOGADA')
    tempo.avancar(1)
    await assentar()

    const estado = await gestor.estado(partidaId)
    expect(estado?.fase).toBe('RESULTADO')
    expect(estado?.resultado?.tipo).toBe('TEMPO_JOGADA')
    expect(fases).toEqual(['RESULTADO'])
    expect(tempo.pendentes()).toEqual([]) // em RESULTADO não corre cronómetro
  })

  test('interrogação com e sem cronómetro', async () => {
    const { tempo, gestor } = preparar()
    const comTempo = (await criada(gestor)).partidaId
    const semTempo = (await criada(gestor, { tempoInterrogacaoSeg: null })).partidaId

    for (const id of [comTempo, semTempo]) {
      await gestor.executar(id, { tipo: 'JOGAR_LETRA', seq: 1, letra: 'B', fechar: false })
      await gestor.executar(id, { tipo: 'INTERROGAR', seq: 2 })
    }
    expect(tempo.pendentes()).toEqual([T0 + 20_000])

    tempo.avancar(20_000)
    await assentar()
    expect((await gestor.estado(comTempo))?.resultado?.tipo).toBe('INTERROGACAO_INVALIDA')
    expect((await gestor.estado(semTempo))?.fase).toBe('INTERROGACAO')
  })

  test('disparo antes do prazo volta a agendar', async () => {
    const { tempo, gestor } = preparar()
    const { partidaId } = await criada(gestor)
    tempo.dispararJa()
    await assentar()
    expect((await gestor.estado(partidaId))?.fase).toBe('JOGADA')
    expect(tempo.pendentes()).toEqual([T0 + 15_000])
  })

  test('temporizador antigo não afeta o estado novo', async () => {
    const { tempo, gestor } = preparar()
    const { partidaId } = await criada(gestor)
    await gestor.executar(partidaId, { tipo: 'JOGAR_LETRA', seq: 1, letra: 'B', fechar: false })
    tempo.avancar(15_000) // o prazo antigo (T0+15000) foi cancelado; o novo é T0+15000 também
    await assentar()
    expect(await seqDe(gestor, partidaId)).toBe(3)
    const estado = await gestor.estado(partidaId)
    expect(estado?.resultado?.tipo).toBe('TEMPO_JOGADA')
    expect(estado?.jogadores[1]?.penalizacoes).toBe(1)
  })
})

describe('várias instâncias', () => {
  test('partilham o estado, avisam-se e o prazo conta uma só vez', async () => {
    const tempo = tempoFalso(T0)
    const repositorio = new ColecaoMemoria<DadosPartida>()
    const barramento = new BarramentoMemoria()
    const nova = () =>
      new GestorPartidas({
        temas: temasTeste(),
        repositorio,
        barramento,
        relogio: tempo.relogio,
        agendador: tempo.agendador,
      })
    const a = nova()
    const b = nova()

    const { partidaId } = await criada(a)
    const vistosEmB: string[] = []
    await b.subscrever(partidaId, (e) => vistosEmB.push(e.mesa))

    await a.executar(partidaId, { tipo: 'JOGAR_LETRA', seq: 1, letra: 'B', fechar: false })
    await assentar()
    expect(vistosEmB).toEqual(['B'])
    // A e B têm cada um o seu temporizador para o mesmo prazo.
    expect(tempo.pendentes()).toEqual([T0 + 15_000, T0 + 15_000])

    tempo.avancar(15_000)
    await assentar()
    const estado = await b.estado(partidaId)
    expect(estado?.resultado?.tipo).toBe('TEMPO_JOGADA')
    expect(estado?.jogadores[1]?.penalizacoes).toBe(1)
  })
})

describe('limparInativas', () => {
  test('remove partidas sem atividade há mais de 6 horas', async () => {
    const { tempo, gestor } = preparar()
    const parada = (await criada(gestor)).partidaId
    const ativa = await criada(gestor)

    tempo.avancar(5 * 60 * 60 * 1000)
    await gestor.aceder(ativa.partidaId, ativa.token)
    tempo.avancar(INATIVIDADE_MAX_MS - 5 * 60 * 60 * 1000)
    await assentar()

    expect(await gestor.limparInativas()).toEqual([parada])
    expect(await gestor.estado(parada)).toBeNull()
    expect(await gestor.estado(ativa.partidaId)).not.toBeNull()
  })

  test('encerrar cancela os temporizadores desta instância', async () => {
    const { tempo, gestor } = preparar()
    await criada(gestor)
    gestor.encerrar()
    expect(tempo.pendentes()).toEqual([])
  })
})
