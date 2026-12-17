import type { IndiceDicionario } from '../dicionario.ts'

export const BURRINHO = 'BURRINHO'
export const MAX_PENALIZACOES = BURRINHO.length
export const MIN_JOGADORES = 2
export const MAX_JOGADORES = 8
export const TEMPO_MIN_SEG = 5
export const TEMPO_MAX_SEG = 300

export interface Configuracao {
  /** Slug do tema (ex.: "paises"). */
  tema: string
  /** Iniciais dos jogadores, na ordem de cadastro. */
  jogadores: string[]
  exigirAcentos: boolean
  tempoJogadaSeg: number
  /** `null` = interrogação sem cronómetro. */
  tempoInterrogacaoSeg: number | null
}

export interface Jogador {
  iniciais: string
  penalizacoes: number
}

export type Fase = 'JOGADA' | 'INTERROGACAO' | 'RESULTADO' | 'FIM'

export interface PalavraUsada {
  entradaId: string
  /** Grafia principal da entrada. */
  palavra: string
  /** Índice do jogador que a usou (quem fechou ou quem respondeu). */
  jogador: number
}

export interface Penalizacao {
  jogador: number
  /** Letra de BURRINHO recebida. */
  letra: string
  eliminado: boolean
}

export type MotivoFechoInvalido = 'NAO_EXISTE' | 'JA_USADA'
export type MotivoRespostaInvalida =
  'NAO_COMECA_COM_MESA' | 'NAO_EXISTE' | 'JA_USADA' | 'TEMPO_ESGOTADO'

export type Resultado =
  | {
      tipo: 'FECHO_VALIDO'
      jogador: number
      mesa: string
      palavra: string
      penalizacao: null
    }
  | {
      tipo: 'FECHO_INVALIDO'
      jogador: number
      mesa: string
      motivo: MotivoFechoInvalido
      penalizacao: Penalizacao
    }
  | {
      tipo: 'TEMPO_JOGADA'
      jogador: number
      mesa: string
      penalizacao: Penalizacao
    }
  | {
      tipo: 'INTERROGACAO_VALIDA'
      interrogador: number
      interrogado: number
      mesa: string
      resposta: string
      palavra: string
      penalizacao: Penalizacao
    }
  | {
      tipo: 'INTERROGACAO_INVALIDA'
      interrogador: number
      interrogado: number
      mesa: string
      /** `null` quando o tempo esgotou sem resposta. */
      resposta: string | null
      motivo: MotivoRespostaInvalida
      penalizacao: Penalizacao
    }

export interface EstadoPartida {
  config: Configuracao
  jogadores: Jogador[]
  fase: Fase
  /** Incrementa a cada transição; ações com `seq` diferente são rejeitadas. */
  seq: number
  /** Índice do jogador da vez (relevante em JOGADA). */
  vez: number
  mesa: string
  /** Índice de quem colocou a última letra da mesa. */
  autorUltimaLetra: number | null
  interrogacao: { interrogador: number; interrogado: number } | null
  /** Instante (ms epoch) em que o tempo esgota; `null` = sem cronómetro a correr. */
  prazo: number | null
  usadas: PalavraUsada[]
  /** Desfecho da última palavra (visível em RESULTADO e FIM). */
  resultado: Resultado | null
  /** Quem inicia a próxima palavra (visível em RESULTADO). */
  proximoAComecar: number | null
  vencedor: number | null
}

export type Acao =
  | { tipo: 'JOGAR_LETRA'; seq: number; letra: string; fechar: boolean }
  | { tipo: 'INTERROGAR'; seq: number }
  | { tipo: 'RESPONDER'; seq: number; palavra: string }
  | { tipo: 'TEMPO_ESGOTADO'; seq: number }
  | { tipo: 'CONTINUAR'; seq: number }

export type CodigoErro =
  | 'SEQ_DESATUALIZADO'
  | 'FASE_INVALIDA'
  | 'PARTIDA_TERMINADA'
  | 'LETRA_INVALIDA'
  | 'SEPARADOR_INVALIDO'
  | 'MESA_VAZIA'
  | 'RESPOSTA_VAZIA'
  | 'PRAZO_ESGOTADO'
  | 'PRAZO_NAO_ATINGIDO'
  | 'SEM_PRAZO'

export type ErroConfiguracao =
  | 'TEMA_VAZIO'
  | 'JOGADORES_INSUFICIENTES'
  | 'JOGADORES_EXCESSIVOS'
  | 'INICIAIS_INVALIDAS'
  | 'INICIAIS_REPETIDAS'
  | 'TEMPO_JOGADA_INVALIDO'
  | 'TEMPO_INTERROGACAO_INVALIDO'

export interface ContextoMotor {
  /** Instante atual em ms epoch. */
  agora: number
  dicionario: IndiceDicionario
}

export type ResultadoAcao = { ok: true; estado: EstadoPartida } | { ok: false; erro: CodigoErro }

export type ResultadoCriacao =
  { ok: true; estado: EstadoPartida } | { ok: false; erros: ErroConfiguracao[] }
