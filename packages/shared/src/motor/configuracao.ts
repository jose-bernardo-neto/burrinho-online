import {
  type Configuracao,
  type ErroConfiguracao,
  MAX_JOGADORES,
  MIN_JOGADORES,
  TEMPO_MAX_SEG,
  TEMPO_MIN_SEG,
} from './tipos.ts'

const FORMATO_INICIAIS = /^[A-Z]{2,3}$/

/** Iniciais já normalizadas com 2 ou 3 letras A–Z. */
export const iniciaisValidas = (iniciais: string): boolean => FORMATO_INICIAIS.test(iniciais)

export function normalizarIniciais(iniciais: string): string {
  return iniciais.trim().toUpperCase()
}

export function normalizarConfiguracao(config: Configuracao): Configuracao {
  return {
    ...config,
    tema: config.tema.trim(),
    jogadores: config.jogadores.map(normalizarIniciais),
  }
}

function tempoValido(segundos: number): boolean {
  return Number.isInteger(segundos) && segundos >= TEMPO_MIN_SEG && segundos <= TEMPO_MAX_SEG
}

/** Valida uma configuração já normalizada. Lista vazia = válida. */
export function validarConfiguracao(config: Configuracao): ErroConfiguracao[] {
  const erros: ErroConfiguracao[] = []

  if (config.tema === '') erros.push('TEMA_VAZIO')

  if (config.jogadores.length < MIN_JOGADORES) erros.push('JOGADORES_INSUFICIENTES')
  if (config.jogadores.length > MAX_JOGADORES) erros.push('JOGADORES_EXCESSIVOS')
  if (config.jogadores.some((i) => !FORMATO_INICIAIS.test(i))) erros.push('INICIAIS_INVALIDAS')
  if (new Set(config.jogadores).size !== config.jogadores.length) erros.push('INICIAIS_REPETIDAS')

  if (!tempoValido(config.tempoJogadaSeg)) erros.push('TEMPO_JOGADA_INVALIDO')
  if (config.tempoInterrogacaoSeg !== null && !tempoValido(config.tempoInterrogacaoSeg)) {
    erros.push('TEMPO_INTERROGACAO_INVALIDO')
  }

  return erros
}
