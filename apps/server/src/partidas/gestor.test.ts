import { describe, expect, test } from 'bun:test'
import type { EstadoPartida } from '@burrinho/shared'
import { configTeste, temasTeste, tempoFalso } from '../testes/auxiliares.ts'
import { GestorPartidas, INATIVIDADE_MAX_MS } from './gestor.ts'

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

function criada(gestor: GestorPartidas, extra = {}) {
  const r = gestor.criar(configTeste(extra))
  if (!r.ok) throw new Error(r.erros.join())
  return r
}

const seqDe = (gestor: GestorPartidas, id: string) => gestor.estado(id)?.seq ?? -1

describe('criar', () => {
  test('cria a partida com id e token distintos', () => {
    const { gestor } = preparar()
    const a = criada(gestor)
    const b = criada(gestor)
    expect(a.partidaId).not.toBe(b.partidaId)
    expect(a.token).not.toBe(b.token)
    expect(a.token.length).toBeGreaterThanOrEqual(32)
    expect(gestor.estado(a.partidaId)?.fase).toBe('JOGADA')
    expect(gestor.total).toBe(2)
  })

  test('rejeita tema inexistente e erros de configuração', () => {
    const { gestor } = preparar()
    expect(gestor.criar(configTeste({ tema: 'planetas' }))).toEqual({
      ok: false,
      erros: ['TEMA_INEXISTENTE'],
    })
    expect(gestor.criar(configTeste({ tema: 'planetas', jogadores: ['AA'] }))).toEqual({
      ok: false,
      erros: ['JOGADORES_INSUFICIENTES', 'TEMA_INEXISTENTE'],
    })
    expect(gestor.criar(configTeste({ tema: ' ' }))).toEqual({ ok: false, erros: ['TEMA_VAZIO'] })
    expect(gestor.total).toBe(0)
  })
})

describe('aceder', () => {
  test('valida id e token', () => {
    const { gestor } = preparar()
    const { partidaId, token } = criada(gestor)
    expect(gestor.aceder(partidaId, token)).toEqual({ ok: true })
    expect(gestor.aceder(partidaId, `${token}x`)).toEqual({ ok: false, erro: 'NAO_AUTORIZADO' })
    expect(gestor.aceder(partidaId, '')).toEqual({ ok: false, erro: 'NAO_AUTORIZADO' })
    expect(gestor.aceder('nao-existe', token)).toEqual({ ok: false, erro: 'PARTIDA_INEXISTENTE' })
  })
})

describe('executar e ouvintes', () => {
  test('aplica a ação e avisa os ouvintes; erros não avisam', () => {
    const { gestor } = preparar()
    const { partidaId } = criada(gestor)
    const recebidos: EstadoPartida[] = []
    const cancelar = gestor.subscrever(partidaId, (e) => recebidos.push(e))

    const r = gestor.executar(partidaId, { tipo: 'JOGAR_LETRA', seq: 1, letra: 'B', fechar: false })
    expect(r.ok).toBe(true)
    expect(recebidos.map((e) => e.mesa)).toEqual(['B'])

    expect(gestor.executar(partidaId, { tipo: 'INTERROGAR', seq: 1 })).toEqual({
      ok: false,
      erro: 'SEQ_DESATUALIZADO',
    })
    expect(recebidos).toHaveLength(1)

    cancelar?.()
    gestor.executar(partidaId, { tipo: 'JOGAR_LETRA', seq: 2, letra: 'R', fechar: false })
    expect(recebidos).toHaveLength(1)
  })

  test('um ouvinte com erro não impede os outros', () => {
    const { gestor } = preparar()
    const { partidaId } = criada(gestor)
    let chamado = false
    gestor.subscrever(partidaId, () => {
      throw new Error('falhou')
    })
    gestor.subscrever(partidaId, () => {
      chamado = true
    })
    const erroOriginal = console.error
    console.error = () => {}
    try {
      gestor.executar(partidaId, { tipo: 'JOGAR_LETRA', seq: 1, letra: 'B', fechar: false })
    } finally {
      console.error = erroOriginal
    }
    expect(chamado).toBe(true)
  })

  test('partida inexistente', () => {
    const { gestor } = preparar()
    expect(gestor.executar('x', { tipo: 'CONTINUAR', seq: 1 })).toEqual({
      ok: false,
      erro: 'PARTIDA_INEXISTENTE',
    })
    expect(gestor.subscrever('x', () => {})).toBeNull()
  })
})

describe('temporizadores', () => {
  test('agenda o prazo da jogada e reagenda a cada letra', () => {
    const { tempo, gestor } = preparar()
    const { partidaId } = criada(gestor)
    expect(tempo.pendentes()).toEqual([T0 + 15_000])

    tempo.avancar(2_000)
    gestor.executar(partidaId, { tipo: 'JOGAR_LETRA', seq: 1, letra: 'B', fechar: false })
    expect(tempo.pendentes()).toEqual([T0 + 17_000])
  })

  test('dispara TEMPO_ESGOTADO no prazo e avisa os ouvintes', () => {
    const { tempo, gestor } = preparar()
    const { partidaId } = criada(gestor)
    const fases: string[] = []
    gestor.subscrever(partidaId, (e) => fases.push(e.fase))

    tempo.avancar(14_999)
    expect(gestor.estado(partidaId)?.fase).toBe('JOGADA')
    tempo.avancar(1)

    const estado = gestor.estado(partidaId)
    expect(estado?.fase).toBe('RESULTADO')
    expect(estado?.resultado?.tipo).toBe('TEMPO_JOGADA')
    expect(fases).toEqual(['RESULTADO'])
    expect(tempo.pendentes()).toEqual([]) // em RESULTADO não corre cronómetro
  })

  test('interrogação com e sem cronómetro', () => {
    const { tempo, gestor } = preparar()
    const comTempo = criada(gestor).partidaId
    const semTempo = criada(gestor, { tempoInterrogacaoSeg: null }).partidaId

    for (const id of [comTempo, semTempo]) {
      gestor.executar(id, { tipo: 'JOGAR_LETRA', seq: 1, letra: 'B', fechar: false })
      gestor.executar(id, { tipo: 'INTERROGAR', seq: 2 })
    }
    expect(tempo.pendentes()).toEqual([T0 + 20_000])

    tempo.avancar(20_000)
    expect(gestor.estado(comTempo)?.resultado?.tipo).toBe('INTERROGACAO_INVALIDA')
    expect(gestor.estado(semTempo)?.fase).toBe('INTERROGACAO')
  })

  test('disparo antes do prazo volta a agendar', () => {
    const { tempo, gestor } = preparar()
    const { partidaId } = criada(gestor)
    tempo.dispararJa()
    expect(gestor.estado(partidaId)?.fase).toBe('JOGADA')
    expect(tempo.pendentes()).toEqual([T0 + 15_000])
  })

  test('temporizador antigo não afeta o estado novo', () => {
    const { tempo, gestor } = preparar()
    const { partidaId } = criada(gestor)
    gestor.executar(partidaId, { tipo: 'JOGAR_LETRA', seq: 1, letra: 'B', fechar: false })
    tempo.avancar(15_000) // o prazo antigo (T0+15000) foi cancelado; o novo é T0+15000 também
    expect(seqDe(gestor, partidaId)).toBe(3)
    expect(gestor.estado(partidaId)?.resultado?.tipo).toBe('TEMPO_JOGADA')
    expect(gestor.estado(partidaId)?.jogadores[1]?.penalizacoes).toBe(1)
  })
})

describe('limparInativas', () => {
  test('remove partidas sem atividade há mais de 6 horas', () => {
    const { tempo, gestor } = preparar()
    const parada = criada(gestor).partidaId
    const ativa = criada(gestor)

    tempo.avancar(5 * 60 * 60 * 1000)
    gestor.aceder(ativa.partidaId, ativa.token)
    tempo.avancar(INATIVIDADE_MAX_MS - 5 * 60 * 60 * 1000)

    expect(gestor.limparInativas()).toEqual([parada])
    expect(gestor.estado(parada)).toBeNull()
    expect(gestor.estado(ativa.partidaId)).not.toBeNull()
  })

  test('encerrar cancela temporizadores', () => {
    const { tempo, gestor } = preparar()
    criada(gestor)
    gestor.encerrar()
    expect(gestor.total).toBe(0)
    expect(tempo.pendentes()).toEqual([])
  })
})
