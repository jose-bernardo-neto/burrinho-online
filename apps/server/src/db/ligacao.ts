import { Database } from 'bun:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { type BunSQLiteDatabase, drizzle } from 'drizzle-orm/bun-sqlite'
import { migrate } from 'drizzle-orm/bun-sqlite/migrator'
import * as schema from './schema.ts'

export type BaseDados = BunSQLiteDatabase<typeof schema>

const PASTA_MIGRACOES = join(import.meta.dir, '../../drizzle')

/**
 * Abre (ou cria) a base SQLite e aplica as migrações pendentes.
 * Use ":memory:" para uma base temporária (testes).
 */
export function abrirBase(caminho: string): BaseDados {
  if (caminho !== ':memory:') mkdirSync(dirname(caminho), { recursive: true })

  const sqlite = new Database(caminho, { create: true, strict: true })
  sqlite.run('PRAGMA journal_mode = WAL')
  sqlite.run('PRAGMA foreign_keys = ON')

  const db = drizzle({ client: sqlite, schema })
  migrate(db, { migrationsFolder: PASTA_MIGRACOES })
  return db
}
