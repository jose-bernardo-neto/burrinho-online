import type { RespostaCriarPartida } from '@burrinho/shared'
import { Elysia, t } from 'elysia'
import type { GestorPartidas } from '../partidas/gestor.ts'

const corpoCriarPartida = t.Object({
  tema: t.String({ maxLength: 64 }),
  jogadores: t.Array(t.String({ maxLength: 8 }), { maxItems: 16 }),
  exigirAcentos: t.Boolean(),
  tempoJogadaSeg: t.Number(),
  tempoInterrogacaoSeg: t.Nullable(t.Number()),
})

export function rotasPartidas(gestor: GestorPartidas) {
  return new Elysia().post(
    '/api/partidas',
    async ({ body, status }) => {
      const resultado = (await gestor.criar(body)) satisfies RespostaCriarPartida
      return resultado.ok ? status(201, resultado) : status(400, resultado)
    },
    { body: corpoCriarPartida },
  )
}
