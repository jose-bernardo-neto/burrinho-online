/**
 * Contrato de mensagens entre cliente e servidor (WebSocket em /ws) e
 * formas das respostas HTTP. Ver PLANO.md, secção 4.
 */

import type { CodigoErro, Configuracao, ErroConfiguracao, EstadoPartida } from './motor/tipos.ts'

// ── HTTP ─────────────────────────────────────────────────────────────────────

export interface TemaResumo {
  slug: string
  nome: string
}

export type PedidoCriarPartida = Configuracao

export type RespostaCriarPartida =
  | { ok: true; partidaId: string; token: string }
  | { ok: false; erros: (ErroConfiguracao | 'TEMA_INEXISTENTE')[] }

// ── WebSocket: cliente → servidor ────────────────────────────────────────────

export type MensagemCliente =
  | { t: 'entrar'; partidaId: string; token: string }
  | { t: 'letra'; seq: number; letra: string; fechar: boolean }
  | { t: 'interrogar'; seq: number }
  | { t: 'responder'; seq: number; palavra: string }
  | { t: 'continuar'; seq: number }

// ── WebSocket: servidor → cliente ────────────────────────────────────────────

export type CodigoErroProtocolo =
  CodigoErro | 'MENSAGEM_INVALIDA' | 'PARTIDA_INEXISTENTE' | 'NAO_AUTORIZADO' | 'NAO_ENTROU'

export type MensagemServidor =
  | {
      t: 'estado'
      /** Relógio do servidor no envio (ms epoch), para o cliente corrigir o desfasamento. */
      agoraServidor: number
      partidaId: string
      partida: EstadoPartida
    }
  | { t: 'erro'; codigo: CodigoErroProtocolo }
