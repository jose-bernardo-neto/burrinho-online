import { estaAtivo } from './motor.ts'
import type { Acao, EstadoPartida } from './tipos.ts'

export type TipoAcaoJogador = Exclude<Acao['tipo'], 'TEMPO_ESGOTADO'>

/**
 * No modo online, cada jogador só pode fazer o que lhe cabe:
 * - jogar letra ou interrogar: o jogador da vez;
 * - responder: o interrogado;
 * - continuar: qualquer jogador da partida.
 * O motor continua a validar a ação em si (fase, seq, letra…).
 */
export function jogadorPodeAgir(
  estado: EstadoPartida,
  indice: number | null,
  tipo: TipoAcaoJogador,
): boolean {
  if (indice === null || !estado.jogadores[indice]) return false
  switch (tipo) {
    case 'JOGAR_LETRA':
    case 'INTERROGAR':
      return estado.fase === 'JOGADA' && estado.vez === indice && estaAtivo(estado, indice)
    case 'RESPONDER':
      return estado.fase === 'INTERROGACAO' && estado.interrogacao?.interrogado === indice
    case 'CONTINUAR':
      return estado.fase === 'RESULTADO'
  }
}
