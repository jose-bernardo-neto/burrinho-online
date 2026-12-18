import { and, eq, gt, lt, notExists, sql } from 'drizzle-orm'
import type { BaseDados } from '../db/ligacao.ts'
import { sessoes, utilizadores } from '../db/schema.ts'

/** Convidados ficam pelo menos isto antes de poderem ser apagados. */
export const IDADE_MINIMA_ANONIMO_MS = 24 * 60 * 60 * 1000

/**
 * Apaga utilizadores anónimos (convidados) sem nenhuma sessão válida e criados
 * há mais de `idadeMinimaMs`. As sessões e contas vão por cascata.
 * Devolve quantos foram apagados.
 */
export function limparAnonimos(
  db: BaseDados,
  agora = Date.now(),
  idadeMinimaMs = IDADE_MINIMA_ANONIMO_MS,
): number {
  const apagados = db
    .delete(utilizadores)
    .where(
      and(
        eq(utilizadores.isAnonymous, true),
        lt(utilizadores.createdAt, new Date(agora - idadeMinimaMs)),
        notExists(
          db
            .select({ um: sql`1` })
            .from(sessoes)
            .where(
              and(eq(sessoes.userId, utilizadores.id), gt(sessoes.expiresAt, new Date(agora))),
            ),
        ),
      ),
    )
    .returning({ id: utilizadores.id })
    .all()
  return apagados.length
}
