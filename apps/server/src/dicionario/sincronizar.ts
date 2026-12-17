import { eq, notInArray } from 'drizzle-orm'
import type { BaseDados } from '../db/ligacao.ts'
import { entradas, grafias, temas } from '../db/schema.ts'
import { idEntrada, type SeedTema, validarSeed, versaoSeed } from './seeds.ts'

export type AcaoSincronizacao = 'criado' | 'atualizado' | 'inalterado'

export interface RelatorioSincronizacao {
  temas: { slug: string; acao: AcaoSincronizacao }[]
  removidos: string[]
}

/**
 * Faz a base refletir os seeds: cria temas novos, substitui as entradas dos
 * temas cujo seed mudou (comparando o hash) e remove temas sem seed.
 * Os seeds são a fonte de verdade dos dicionários.
 */
export function sincronizarSeeds(
  db: BaseDados,
  seeds: readonly SeedTema[],
): RelatorioSincronizacao {
  for (const seed of seeds) {
    const problemas = validarSeed(seed)
    if (problemas.length > 0) {
      throw new Error(`Seed "${seed.slug}" inválido:\n- ${problemas.join('\n- ')}`)
    }
  }

  return db.transaction((tx) => {
    const relatorio: RelatorioSincronizacao = { temas: [], removidos: [] }

    for (const seed of seeds) {
      const versao = versaoSeed(seed)
      const existente = tx.select().from(temas).where(eq(temas.slug, seed.slug)).get()

      if (existente?.versaoSeed === versao) {
        relatorio.temas.push({ slug: seed.slug, acao: 'inalterado' })
        continue
      }

      let temaId: number
      if (existente) {
        temaId = existente.id
        tx.delete(entradas).where(eq(entradas.temaId, temaId)).run()
        tx.update(temas)
          .set({ nome: seed.nome, versaoSeed: versao })
          .where(eq(temas.id, temaId))
          .run()
      } else {
        temaId = tx
          .insert(temas)
          .values({ slug: seed.slug, nome: seed.nome, versaoSeed: versao })
          .returning({ id: temas.id })
          .get().id
      }

      const linhasEntradas = seed.entradas.map((g) => ({
        id: idEntrada(seed.slug, g[0] ?? ''),
        temaId,
      }))
      const linhasGrafias = seed.entradas.flatMap((g, i) =>
        g.map((grafia, ordem) => ({ entradaId: linhasEntradas[i]?.id ?? '', grafia, ordem })),
      )
      tx.insert(entradas).values(linhasEntradas).run()
      tx.insert(grafias).values(linhasGrafias).run()

      relatorio.temas.push({ slug: seed.slug, acao: existente ? 'atualizado' : 'criado' })
    }

    const slugs = seeds.map((s) => s.slug)
    const aRemover = tx
      .select({ slug: temas.slug })
      .from(temas)
      .where(notInArray(temas.slug, slugs))
      .all()
    if (aRemover.length > 0) {
      tx.delete(temas).where(notInArray(temas.slug, slugs)).run()
      relatorio.removidos = aRemover.map((t) => t.slug)
    }

    return relatorio
  })
}
