import { describe, expect, test } from 'bun:test'
import { criarApp } from '../app.ts'
import { abrirBase } from '../db/ligacao.ts'
import { GestorPartidas } from '../partidas/gestor.ts'
import { carregarTemas } from './carregar.ts'
import { SEEDS, type SeedTema } from './seeds.ts'
import { sincronizarSeeds } from './sincronizar.ts'

const paises: SeedTema = {
  slug: 'paises',
  nome: 'Países',
  entradas: [['Brasil'], ['Irão', 'Irã'], ['Guiné-Bissau']],
}
const frutas: SeedTema = { slug: 'frutas', nome: 'Frutas', entradas: [['Maçã'], ['Pera', 'Pêra']] }

describe('sincronizarSeeds', () => {
  test('cria temas novos e não mexe nos inalterados', () => {
    const db = abrirBase(':memory:')
    expect(sincronizarSeeds(db, [paises, frutas])).toEqual({
      temas: [
        { slug: 'paises', acao: 'criado' },
        { slug: 'frutas', acao: 'criado' },
      ],
      removidos: [],
    })
    expect(sincronizarSeeds(db, [paises, frutas]).temas.map((t) => t.acao)).toEqual([
      'inalterado',
      'inalterado',
    ])
  })

  test('substitui as entradas quando o seed muda', () => {
    const db = abrirBase(':memory:')
    sincronizarSeeds(db, [paises])
    const editado: SeedTema = { ...paises, entradas: [['Brasil'], ['Peru']] }
    expect(sincronizarSeeds(db, [editado]).temas).toEqual([{ slug: 'paises', acao: 'atualizado' }])

    const { indice, totalEntradas } = carregarTemas(db).get('paises') ?? expect.unreachable()
    expect(totalEntradas).toBe(2)
    expect(indice.procurarPorResposta('Peru', false)?.id).toBe('paises:peru')
    expect(indice.procurarPorResposta('Irão', false)).toBeNull()
  })

  test('remove temas que deixaram de ter seed', () => {
    const db = abrirBase(':memory:')
    sincronizarSeeds(db, [paises, frutas])
    expect(sincronizarSeeds(db, [paises]).removidos).toEqual(['frutas'])
    expect([...carregarTemas(db).keys()]).toEqual(['paises'])
  })

  test('recusa seeds inválidos sem alterar a base', () => {
    const db = abrirBase(':memory:')
    sincronizarSeeds(db, [paises])
    const invalido: SeedTema = { ...frutas, entradas: [['Maçã!']] }
    expect(() => sincronizarSeeds(db, [paises, invalido])).toThrow('Seed "frutas" inválido')
    expect([...carregarTemas(db).keys()]).toEqual(['paises'])
  })
})

describe('carregarTemas', () => {
  test('constrói o índice com grafia principal e variantes', () => {
    const db = abrirBase(':memory:')
    sincronizarSeeds(db, [paises, frutas])
    const temas = carregarTemas(db)

    expect([...temas.values()].map((t) => t.nome)).toEqual(['Frutas', 'Países'])

    const { indice } = temas.get('paises') ?? expect.unreachable()
    const irao = indice.procurarPorMesa('IRA', false)
    expect(irao).toEqual({ id: 'paises:irao', grafias: ['Irão', 'Irã'] })
    expect(indice.procurarPorMesa('GUINE-BISSAU', false)?.grafias[0]).toBe('Guiné-Bissau')
    expect(temas.get('frutas')?.indice.procurarPorResposta('maçã', true)?.id).toBe('frutas:maca')
  })

  test('carrega os seeds reais do projeto', () => {
    const db = abrirBase(':memory:')
    sincronizarSeeds(db, SEEDS)
    const temas = carregarTemas(db)
    for (const s of SEEDS) expect(temas.get(s.slug)?.totalEntradas).toBe(s.entradas.length)
  })
})

describe('GET /api/temas', () => {
  test('lista slug e nome dos temas carregados', async () => {
    const db = abrirBase(':memory:')
    sincronizarSeeds(db, [paises, frutas])
    const temas = carregarTemas(db)
    const app = criarApp({ temas, gestor: new GestorPartidas({ temas }) })
    const resposta = await app.handle(new Request('http://localhost/api/temas'))
    expect(await resposta.json()).toEqual([
      { slug: 'frutas', nome: 'Frutas' },
      { slug: 'paises', nome: 'Países' },
    ])
  })
})
