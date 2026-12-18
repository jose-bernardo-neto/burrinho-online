import { describe, expect, test } from 'bun:test'
import { abrirBase } from '../db/ligacao.ts'
import { sessoes, utilizadores } from '../db/schema.ts'
import { IDADE_MINIMA_ANONIMO_MS, limparAnonimos } from './limpeza.ts'

const AGORA = Date.UTC(2026, 11, 18)
const DIA = 24 * 60 * 60 * 1000

describe('limparAnonimos', () => {
  test('apaga só convidados antigos sem sessão válida', () => {
    const db = abrirBase(':memory:')
    const criar = (id: string, anonimo: boolean, idadeMs: number) =>
      db
        .insert(utilizadores)
        .values({
          id,
          name: id,
          email: `${id}@teste.ao`,
          isAnonymous: anonimo,
          createdAt: new Date(AGORA - idadeMs),
          updatedAt: new Date(AGORA - idadeMs),
        })
        .run()
    const sessao = (id: string, utilizador: string, expiraEmMs: number) =>
      db
        .insert(sessoes)
        .values({ id, token: id, userId: utilizador, expiresAt: new Date(AGORA + expiraEmMs) })
        .run()

    criar('antigo-sem-sessao', true, 40 * DIA)
    criar('antigo-sessao-expirada', true, 40 * DIA)
    sessao('s1', 'antigo-sessao-expirada', -DIA)
    criar('antigo-com-sessao', true, 40 * DIA)
    sessao('s2', 'antigo-com-sessao', DIA)
    criar('recente', true, IDADE_MINIMA_ANONIMO_MS / 2)
    criar('conta-normal', false, 400 * DIA)

    expect(limparAnonimos(db, AGORA)).toBe(2)
    const restantes = db
      .select({ id: utilizadores.id })
      .from(utilizadores)
      .all()
      .map((u) => u.id)
    expect(restantes.sort()).toEqual(['antigo-com-sessao', 'conta-normal', 'recente'])
    // A sessão expirada foi por cascata.
    expect(
      db
        .select()
        .from(sessoes)
        .all()
        .map((s) => s.id),
    ).toEqual(['s2'])
  })
})
