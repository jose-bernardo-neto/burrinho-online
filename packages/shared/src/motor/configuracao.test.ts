import { describe, expect, test } from 'bun:test'
import { normalizarConfiguracao, validarConfiguracao } from './configuracao.ts'
import type { Configuracao } from './tipos.ts'

const base: Configuracao = {
  tema: 'paises',
  jogadores: ['JN', 'AB'],
  exigirAcentos: false,
  tempoJogadaSeg: 15,
  tempoInterrogacaoSeg: null,
}

const validar = (extra: Partial<Configuracao>) =>
  validarConfiguracao(normalizarConfiguracao({ ...base, ...extra }))

describe('validarConfiguracao', () => {
  test('configuração mínima é válida', () => {
    expect(validar({})).toEqual([])
  })

  test('normaliza iniciais antes de validar', () => {
    expect(normalizarConfiguracao({ ...base, jogadores: [' jn ', 'ab'] }).jogadores).toEqual([
      'JN',
      'AB',
    ])
    expect(validar({ jogadores: ['jn', 'abc'] })).toEqual([])
  })

  test('número de jogadores entre 2 e 8', () => {
    expect(validar({ jogadores: ['JN'] })).toContain('JOGADORES_INSUFICIENTES')
    const nove = ['AA', 'BB', 'CC', 'DD', 'EE', 'FF', 'GG', 'HH', 'II']
    expect(validar({ jogadores: nove })).toContain('JOGADORES_EXCESSIVOS')
    expect(validar({ jogadores: nove.slice(0, 8) })).toEqual([])
  })

  test('iniciais com 2 a 3 letras A–Z', () => {
    expect(validar({ jogadores: ['J', 'AB'] })).toContain('INICIAIS_INVALIDAS')
    expect(validar({ jogadores: ['JNMA', 'AB'] })).toContain('INICIAIS_INVALIDAS')
    expect(validar({ jogadores: ['J1', 'AB'] })).toContain('INICIAIS_INVALIDAS')
    expect(validar({ jogadores: ['JÃ', 'AB'] })).toContain('INICIAIS_INVALIDAS')
  })

  test('iniciais únicas (sem diferença de maiúsculas)', () => {
    expect(validar({ jogadores: ['JN', 'jn'] })).toContain('INICIAIS_REPETIDAS')
  })

  test('tempos inteiros entre 5 e 300 segundos', () => {
    expect(validar({ tempoJogadaSeg: 4 })).toContain('TEMPO_JOGADA_INVALIDO')
    expect(validar({ tempoJogadaSeg: 301 })).toContain('TEMPO_JOGADA_INVALIDO')
    expect(validar({ tempoJogadaSeg: 10.5 })).toContain('TEMPO_JOGADA_INVALIDO')
    expect(validar({ tempoInterrogacaoSeg: 0 })).toContain('TEMPO_INTERROGACAO_INVALIDO')
    expect(validar({ tempoInterrogacaoSeg: 30 })).toEqual([])
  })

  test('tema obrigatório', () => {
    expect(validar({ tema: '  ' })).toContain('TEMA_VAZIO')
  })
})
