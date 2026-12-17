import { describe, expect, test } from 'bun:test'
import { criarIndice } from './dicionario.ts'

const indice = criarIndice([
  { id: 'irao', grafias: ['Irão', 'Irã'] },
  { id: 'maca', grafias: ['Maçã'] },
  { id: 'guine-bissau', grafias: ['Guiné-Bissau'] },
  { id: 'costa-rica', grafias: ['Costa Rica'] },
])

describe('procurarPorMesa', () => {
  test('sem acentos: qualquer grafia dobrada corresponde', () => {
    expect(indice.procurarPorMesa('IRAO', false)?.id).toBe('irao')
    expect(indice.procurarPorMesa('IRA', false)?.id).toBe('irao')
    expect(indice.procurarPorMesa('MACA', false)?.id).toBe('maca')
    expect(indice.procurarPorMesa('GUINE-BISSAU', false)?.id).toBe('guine-bissau')
    expect(indice.procurarPorMesa('COSTA RICA', false)?.id).toBe('costa-rica')
  })

  test('com acentos exigidos: o Ç tem de estar na mesa', () => {
    expect(indice.procurarPorMesa('MAÇA', true)?.id).toBe('maca')
    expect(indice.procurarPorMesa('MACA', true)).toBeNull()
  })

  test('prefixos não correspondem', () => {
    expect(indice.procurarPorMesa('GUINE', false)).toBeNull()
    expect(indice.procurarPorMesa('COSTA', false)).toBeNull()
  })
})

describe('procurarPorResposta', () => {
  test('sem acentos: ignora diacríticos, maiúsculas e espaços extra', () => {
    expect(indice.procurarPorResposta('irao', false)?.id).toBe('irao')
    expect(indice.procurarPorResposta('  costa   RICA ', false)?.id).toBe('costa-rica')
    expect(indice.procurarPorResposta('guine - bissau', false)?.id).toBe('guine-bissau')
  })

  test('com acentos exigidos: só grafias exatas (sem diferença de maiúsculas)', () => {
    expect(indice.procurarPorResposta('Irão', true)?.id).toBe('irao')
    expect(indice.procurarPorResposta('irã', true)?.id).toBe('irao')
    expect(indice.procurarPorResposta('Irao', true)).toBeNull()
    expect(indice.procurarPorResposta('Maca', true)).toBeNull()
  })
})
