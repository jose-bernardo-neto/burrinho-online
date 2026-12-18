import type { Acao, MensagemCliente } from '@burrinho/shared'

const MAX_ID = 128
const MAX_LETRA = 4
const MAX_PALAVRA = 100

type Objeto = Record<string, unknown>

const eObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null
const eTexto = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max
const eSeq = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0

/**
 * Converte o que chega pelo WebSocket (texto JSON ou objeto já interpretado)
 * numa mensagem válida, ou `null` se a forma estiver errada.
 */
export function lerMensagemCliente(dado: unknown): MensagemCliente | null {
  let m: unknown = dado
  if (typeof dado === 'string') {
    try {
      m = JSON.parse(dado)
    } catch {
      return null
    }
  }
  if (!eObjeto(m)) return null

  switch (m.t) {
    case 'entrar':
      return eTexto(m.partidaId, MAX_ID) && eTexto(m.token, MAX_ID)
        ? { t: 'entrar', partidaId: m.partidaId, token: m.token }
        : null
    case 'sala':
      return eTexto(m.codigo, 16) ? { t: 'sala', codigo: m.codigo } : null
    case 'letra':
      return eSeq(m.seq) && eTexto(m.letra, MAX_LETRA) && typeof m.fechar === 'boolean'
        ? { t: 'letra', seq: m.seq, letra: m.letra, fechar: m.fechar }
        : null
    case 'interrogar':
      return eSeq(m.seq) ? { t: 'interrogar', seq: m.seq } : null
    case 'responder':
      return eSeq(m.seq) && eTexto(m.palavra, MAX_PALAVRA)
        ? { t: 'responder', seq: m.seq, palavra: m.palavra }
        : null
    case 'continuar':
      return eSeq(m.seq) ? { t: 'continuar', seq: m.seq } : null
    default:
      return null
  }
}

export type MensagemJogo = Exclude<MensagemCliente, { t: 'entrar' } | { t: 'sala' }>

/** Traduz uma mensagem de jogo para a ação do motor. */
export function paraAcao(m: MensagemJogo): Acao {
  switch (m.t) {
    case 'letra':
      return { tipo: 'JOGAR_LETRA', seq: m.seq, letra: m.letra, fechar: m.fechar }
    case 'interrogar':
      return { tipo: 'INTERROGAR', seq: m.seq }
    case 'responder':
      return { tipo: 'RESPONDER', seq: m.seq, palavra: m.palavra }
    case 'continuar':
      return { tipo: 'CONTINUAR', seq: m.seq }
  }
}
