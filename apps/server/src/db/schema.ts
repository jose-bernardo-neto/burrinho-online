import { sql } from 'drizzle-orm'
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

// ── Contas (Better Auth) ─────────────────────────────────────────────────────
// Os nomes das propriedades seguem o modelo do Better Auth (user, session,
// account, verification + `isAnonymous` do plugin anonymous).

const agoraSql = sql`(cast(unixepoch('subsecond') * 1000 as integer))`

export const utilizadores = sqliteTable('utilizadores', {
  id: text('id').primaryKey(),
  name: text('nome').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: integer('email_verificado', { mode: 'boolean' }).notNull().default(false),
  image: text('imagem'),
  isAnonymous: integer('anonimo', { mode: 'boolean' }).notNull().default(false),
  createdAt: integer('criado_em', { mode: 'timestamp_ms' }).notNull().default(agoraSql),
  updatedAt: integer('atualizado_em', { mode: 'timestamp_ms' }).notNull().default(agoraSql),
})

export const sessoes = sqliteTable(
  'sessoes',
  {
    id: text('id').primaryKey(),
    expiresAt: integer('expira_em', { mode: 'timestamp_ms' }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: integer('criado_em', { mode: 'timestamp_ms' }).notNull().default(agoraSql),
    updatedAt: integer('atualizado_em', { mode: 'timestamp_ms' }).notNull().default(agoraSql),
    ipAddress: text('ip'),
    userAgent: text('user_agent'),
    userId: text('utilizador_id')
      .notNull()
      .references(() => utilizadores.id, { onDelete: 'cascade' }),
  },
  (t) => [index('sessoes_utilizador_idx').on(t.userId)],
)

export const contas = sqliteTable(
  'contas',
  {
    id: text('id').primaryKey(),
    accountId: text('conta_id').notNull(),
    providerId: text('fornecedor').notNull(),
    userId: text('utilizador_id')
      .notNull()
      .references(() => utilizadores.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: integer('access_token_expira_em', { mode: 'timestamp_ms' }),
    refreshTokenExpiresAt: integer('refresh_token_expira_em', { mode: 'timestamp_ms' }),
    scope: text('scope'),
    password: text('palavra_passe'),
    createdAt: integer('criado_em', { mode: 'timestamp_ms' }).notNull().default(agoraSql),
    updatedAt: integer('atualizado_em', { mode: 'timestamp_ms' }).notNull().default(agoraSql),
  },
  (t) => [index('contas_utilizador_idx').on(t.userId)],
)

export const verificacoes = sqliteTable(
  'verificacoes',
  {
    id: text('id').primaryKey(),
    identifier: text('identificador').notNull(),
    value: text('valor').notNull(),
    expiresAt: integer('expira_em', { mode: 'timestamp_ms' }).notNull(),
    createdAt: integer('criado_em', { mode: 'timestamp_ms' }).notNull().default(agoraSql),
    updatedAt: integer('atualizado_em', { mode: 'timestamp_ms' }).notNull().default(agoraSql),
  },
  (t) => [index('verificacoes_identificador_idx').on(t.identifier)],
)
