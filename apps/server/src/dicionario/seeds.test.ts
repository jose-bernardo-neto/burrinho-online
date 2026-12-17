import { describe, expect, test } from 'bun:test'
import { idEntrada, SEEDS, type SeedTema, validarSeed } from './seeds.ts'

const seed = (entradas: string[][]): SeedTema => ({ slug: 'teste', nome: 'Teste', entradas })

describe('seeds do projeto', () => {
  for (const s of SEEDS) {
    test(`${s.slug} é válido`, () => {
      expect(validarSeed(s)).toEqual([])
    })
  }

  test('slugs únicos', () => {
    const slugs = SEEDS.map((s) => s.slug)
    expect(new Set(slugs).size).toBe(slugs.length)
  })

  test('cada tema tem um volume mínimo de entradas', () => {
    for (const s of SEEDS) expect(s.entradas.length).toBeGreaterThanOrEqual(50)
  })
})

describe('idEntrada', () => {
  test('deriva um id estável e legível da grafia principal', () => {
    expect(idEntrada('paises', 'Guiné-Bissau')).toBe('paises:guine-bissau')
    expect(idEntrada('paises', 'Costa Rica')).toBe('paises:costa-rica')
    expect(idEntrada('frutas', 'Maçã')).toBe('frutas:maca')
  })
})

describe('validarSeed', () => {
  test('aceita variantes da mesma entrada que coincidem sem acentos', () => {
    expect(validarSeed(seed([['Quénia', 'Quênia']]))).toEqual([])
  })

  test('deteta colisão entre entradas diferentes', () => {
    expect(validarSeed(seed([['Pera'], ['Pêra']]))).toContain(
      'id repetido "teste:pera": "Pera" e "Pêra"',
    )
    expect(validarSeed(seed([['Lama', 'Lhama'], ['Lhama']])).join()).toContain('colide')
  })

  test('deteta caracteres fora do alfabeto da mesa', () => {
    expect(validarSeed(seed([["Côte d'Ivoire"]]))).toEqual([
      `caracteres inválidos em "Côte d'Ivoire"`,
    ])
    expect(validarSeed(seed([['St. Lucia']])).join()).toContain('caracteres inválidos')
    expect(validarSeed(seed([['Guiné--Bissau']])).join()).toContain('caracteres inválidos')
  })

  test('deteta espaços a mais e grafias repetidas', () => {
    expect(validarSeed(seed([['Costa  Rica']])).join()).toContain('espaços a mais')
    expect(validarSeed(seed([['Irão', 'Irão']])).join()).toContain('grafias repetidas')
  })

  test('deteta entradas vazias e metadados inválidos', () => {
    expect(validarSeed(seed([[]]))).toContain('entrada sem grafias')
    expect(validarSeed({ slug: 'Países', nome: ' ', entradas: [] })).toEqual([
      'slug inválido: "Países"',
      'nome vazio',
      'sem entradas',
    ])
  })
})
