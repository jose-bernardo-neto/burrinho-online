import { criarIndice, type EntradaDicionario, type IndiceDicionario } from '@burrinho/shared'
import { asc, eq } from 'drizzle-orm'
import type { BaseDados } from '../db/ligacao.ts'
import { entradas, grafias, temas } from '../db/schema.ts'

export interface TemaCarregado {
  slug: string
  nome: string
  totalEntradas: number
  indice: IndiceDicionario
}

/** Lê todos os temas da base e constrói os índices em memória. */
export function carregarTemas(db: BaseDados): Map<string, TemaCarregado> {
  const linhasTemas = db.select().from(temas).orderBy(asc(temas.nome)).all()
  const resultado = new Map<string, TemaCarregado>()

  for (const tema of linhasTemas) {
    const linhas = db
      .select({ entradaId: grafias.entradaId, grafia: grafias.grafia })
      .from(grafias)
      .innerJoin(entradas, eq(entradas.id, grafias.entradaId))
      .where(eq(entradas.temaId, tema.id))
      .orderBy(asc(grafias.entradaId), asc(grafias.ordem))
      .all()

    const porEntrada = new Map<string, string[]>()
    for (const { entradaId, grafia } of linhas) {
      const lista = porEntrada.get(entradaId)
      if (lista) lista.push(grafia)
      else porEntrada.set(entradaId, [grafia])
    }

    const lista: EntradaDicionario[] = []
    for (const [id, [principal, ...variantes]] of porEntrada) {
      if (principal !== undefined) lista.push({ id, grafias: [principal, ...variantes] })
    }

    resultado.set(tema.slug, {
      slug: tema.slug,
      nome: tema.nome,
      totalEntradas: lista.length,
      indice: criarIndice(lista),
    })
  }

  return resultado
}
