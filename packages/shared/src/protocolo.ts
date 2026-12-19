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

// ── Salas online ─────────────────────────────────────────────────────────────

/** Regras da sala: a configuração da partida sem a lista de jogadores. */
export type RegrasSala = Omit<Configuracao, 'jogadores'>

export type EstadoSala = 'ESPERA' | 'JOGO'

export interface JogadorSala {
  iniciais: string
  anfitriao: boolean
  /** Tem pelo menos uma ligação WebSocket aberta. */
  ligado: boolean
  /** Entrou sem conta. */
  convidado: boolean
}

export interface SalaPublica {
  codigo: string
  estado: EstadoSala
  regras: RegrasSala
  jogadores: JogadorSala[]
  partidaId: string | null
}

export type PedidoCriarSala = RegrasSala & { iniciais: string }

export type ErroSala =
  | 'SEM_SESSAO'
  | 'CONTA_NECESSARIA'
  | 'SALA_INEXISTENTE'
  | 'SALA_CHEIA'
  | 'SALA_EM_JOGO'
  | 'INICIAIS_INVALIDAS'
  | 'INICIAIS_REPETIDAS'
  | 'NAO_E_ANFITRIAO'
  | 'NAO_ESTA_NA_SALA'
  | 'JOGADORES_INSUFICIENTES'
  | 'SALAS_EXCESSIVAS'
  | 'REGRAS_INVALIDAS'

export type RespostaSala =
  | { ok: true; sala: SalaPublica; eu: number | null }
  | { ok: false; erro: ErroSala; detalhes?: (ErroConfiguracao | 'TEMA_INEXISTENTE')[] }

/** Sala aberta por mim (anfitrião), para a gerir em "As minhas salas". */
export interface ResumoSala extends SalaPublica {
  /** Última atividade (ms epoch). */
  atividade: number
}

export type RespostaMinhasSalas =
  { ok: true; salas: ResumoSala[]; maximo: number } | { ok: false; erro: 'SEM_SESSAO' }

export interface ConfigPublica {
  /** Logins sociais ativos no servidor. */
  sociais: ('google' | 'facebook')[]
}

// ── WebSocket: cliente → servidor ────────────────────────────────────────────

export type MensagemCliente =
  | { t: 'entrar'; partidaId: string; token: string }
  /** Modo online: subscreve a sala (a sessão vem do cookie). */
  | { t: 'sala'; codigo: string }
  | { t: 'letra'; seq: number; letra: string; fechar: boolean }
  | { t: 'interrogar'; seq: number }
  | { t: 'responder'; seq: number; palavra: string }
  | { t: 'continuar'; seq: number }

// ── WebSocket: servidor → cliente ────────────────────────────────────────────

export type CodigoErroProtocolo =
  | CodigoErro
  | 'MENSAGEM_INVALIDA'
  | 'PARTIDA_INEXISTENTE'
  | 'NAO_AUTORIZADO'
  | 'NAO_ENTROU'
  | 'NAO_E_A_TUA_VEZ'
  | 'SEM_SESSAO'
  | 'SALA_INEXISTENTE'
  | 'NAO_ESTA_NA_SALA'
  | 'DEMASIADAS_MENSAGENS'

export type MensagemServidor =
  | {
      t: 'estado'
      /** Relógio do servidor no envio (ms epoch), para o cliente corrigir o desfasamento. */
      agoraServidor: number
      partidaId: string
      partida: EstadoPartida
      /** Modo online: o meu índice na partida (`null` = espectador). */
      eu?: number | null
    }
  | { t: 'sala'; sala: SalaPublica; eu: number | null }
  | { t: 'erro'; codigo: CodigoErroProtocolo }
