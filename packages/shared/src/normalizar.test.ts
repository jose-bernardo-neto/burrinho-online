import { describe, expect, test } from 'bun:test'
import { dobrar, formaExata, limparEspacos, teclasPermitidas, validarLetra } from './normalizar.ts'

describe('limparEspacos', () => {
  test('tira pontas e colapsa espaços internos', () => {
    expect(limparEspacos('  costa   rica ')).toBe('costa rica')
  })

  test('remove espaços à volta de hífenes', () => {
    expect(limparEspacos('Guiné - Bissau')).toBe('Guiné-Bissau')
  })
})

describe('dobrar', () => {
  test('sem acentos: maiúsculas, sem diacríticos, Ç vira C', () => {
    expect(dobrar('Guiné-Bissau', false)).toBe('GUINE-BISSAU')
    expect(dobrar('Maçã', false)).toBe('MACA')
    expect(dobrar('Irão', false)).toBe('IRAO')
  })

  test('com acentos exigidos: preserva Ç, remove os restantes diacríticos', () => {
    expect(dobrar('Maçã', true)).toBe('MAÇA')
    expect(dobrar('maçã', true)).toBe('MAÇA')
    expect(dobrar('Irão', true)).toBe('IRAO')
  })

  test('aceita texto em NFD', () => {
    expect(dobrar('Maçã', true)).toBe('MAÇA')
  })
})

describe('formaExata', () => {
  test('preserva diacríticos e normaliza maiúsculas/espaços', () => {
    expect(formaExata('  irão ')).toBe('IRÃO')
    expect(formaExata('Irão')).toBe('IRÃO')
  })
})

describe('teclasPermitidas', () => {
  test('Ç só existe quando a sala exige acentos', () => {
    expect(teclasPermitidas(false)).not.toContain('Ç')
    expect(teclasPermitidas(true)).toContain('Ç')
    expect(teclasPermitidas(false)).toContain(' ')
    expect(teclasPermitidas(false)).toContain('-')
  })
})

describe('validarLetra', () => {
  test('aceita letras e separadores em posições válidas', () => {
    expect(validarLetra('', 'A', false)).toBeNull()
    expect(validarLetra('COSTA', ' ', false)).toBeNull()
    expect(validarLetra('GUINE', '-', false)).toBeNull()
    expect(validarLetra('MA', 'Ç', true)).toBeNull()
  })

  test('rejeita caracteres fora do alfabeto da mesa', () => {
    expect(validarLetra('', '1', false)).toBe('LETRA_INVALIDA')
    expect(validarLetra('', 'Ã', true)).toBe('LETRA_INVALIDA')
    expect(validarLetra('', 'Ç', false)).toBe('LETRA_INVALIDA')
    expect(validarLetra('', 'AB', false)).toBe('LETRA_INVALIDA')
    expect(validarLetra('', 'a', false)).toBe('LETRA_INVALIDA')
  })

  test('separador não pode abrir a mesa nem seguir outro separador', () => {
    expect(validarLetra('', ' ', false)).toBe('SEPARADOR_INVALIDO')
    expect(validarLetra('', '-', false)).toBe('SEPARADOR_INVALIDO')
    expect(validarLetra('COSTA ', '-', false)).toBe('SEPARADOR_INVALIDO')
    expect(validarLetra('GUINE-', ' ', false)).toBe('SEPARADOR_INVALIDO')
  })
})
