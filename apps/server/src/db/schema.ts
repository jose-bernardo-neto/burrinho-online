import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const temas = sqliteTable('temas', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  slug: text('slug').notNull().unique(),
  nome: text('nome').notNull(),
  /** Hash do ficheiro de seed aplicado; muda quando o seed é editado. */
  versaoSeed: text('versao_seed').notNull(),
})

export const entradas = sqliteTable(
  'entradas',
  {
    /** Id estável, derivado da grafia principal (ex.: "paises:irao"). */
    id: text('id').primaryKey(),
    temaId: integer('tema_id')
      .notNull()
      .references(() => temas.id, { onDelete: 'cascade' }),
  },
  (t) => [index('entradas_tema_idx').on(t.temaId)],
)

export const grafias = sqliteTable(
  'grafias',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    entradaId: text('entrada_id')
      .notNull()
      .references(() => entradas.id, { onDelete: 'cascade' }),
    grafia: text('grafia').notNull(),
    /** 0 = grafia principal (pt-PT), mostrada na interface. */
    ordem: integer('ordem').notNull(),
  },
  (t) => [uniqueIndex('grafias_entrada_ordem_idx').on(t.entradaId, t.ordem)],
)
