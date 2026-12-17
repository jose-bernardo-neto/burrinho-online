import { randomBytes, timingSafeEqual } from 'node:crypto'
import {
  type Acao,
  aplicar,
  type CodigoErro,
  type Configuracao,
  criarPartida,
  type ErroConfiguracao,
  type EstadoPartida,
} from '@burrinho/shared'
import type { TemaCarregado } from '../dicionario/carregar.ts'
import { type Agendador, agendadorReal, type Relogio, relogioReal } from './agendador.ts'

export const INATIVIDADE_MAX_MS = 6 * 60 * 60 * 1000

export type Ouvinte = (estado: EstadoPartida) => void

export type ErroAcesso = 'PARTIDA_INEXISTENTE' | 'NAO_AUTORIZADO'

export type ResultadoCriar =
  | { ok: true; partidaId: string; token: string }
  | { ok: false; erros: (ErroConfiguracao | 'TEMA_INEXISTENTE')[] }

export type ResultadoExecutar =
  { ok: true; estado: EstadoPartida } | { ok: false; erro: CodigoErro | 'PARTIDA_INEXISTENTE' }

interface Partida {
  id: string
  token: string
  tema: TemaCarregado
  estado: EstadoPartida
  /** Última ação de um jogador (criar, entrar, jogar). Os timeouts não contam. */
  ultimaAtividade: number
  cancelarTemporizador: (() => void) | null
  ouvintes: Set<Ouvinte>
}

export interface OpcoesGestor {
  temas: ReadonlyMap<string, TemaCarregado>
  relogio?: Relogio
  agendador?: Agendador
  inatividadeMaxMs?: number
}

/**
 * Guarda as partidas ao vivo em memória, aplica as ações através do motor,
 * dispara o TEMPO_ESGOTADO quando o prazo chega e avisa os ouvintes a cada mudança.
 */
export class GestorPartidas {
  readonly #partidas = new Map<string, Partida>()
  readonly #temas: ReadonlyMap<string, TemaCarregado>
  readonly #relogio: Relogio
  readonly #agendador: Agendador
  readonly #inatividadeMaxMs: number

  constructor(opcoes: OpcoesGestor) {
    this.#temas = opcoes.temas
    this.#relogio = opcoes.relogio ?? relogioReal
    this.#agendador = opcoes.agendador ?? agendadorReal
    this.#inatividadeMaxMs = opcoes.inatividadeMaxMs ?? INATIVIDADE_MAX_MS
  }

  get total(): number {
    return this.#partidas.size
  }

  criar(config: Configuracao): ResultadoCriar {
    const agora = this.#relogio()
    const tema = this.#temas.get(config.tema.trim())
    const criacao = criarPartida(config, agora)

    if (!tema || !criacao.ok) {
      const erros: (ErroConfiguracao | 'TEMA_INEXISTENTE')[] = criacao.ok ? [] : criacao.erros
      if (!tema && !erros.includes('TEMA_VAZIO')) erros.push('TEMA_INEXISTENTE')
      return { ok: false, erros }
    }

    const partida: Partida = {
      id: crypto.randomUUID(),
      token: randomBytes(24).toString('base64url'),
      tema,
      estado: criacao.estado,
      ultimaAtividade: agora,
      cancelarTemporizador: null,
      ouvintes: new Set(),
    }
    this.#partidas.set(partida.id, partida)
    this.#programarTemporizador(partida)
    return { ok: true, partidaId: partida.id, token: partida.token }
  }

  /** Verifica id + token. Conta como atividade. */
  aceder(partidaId: string, token: string): { ok: true } | { ok: false; erro: ErroAcesso } {
    const partida = this.#partidas.get(partidaId)
    if (!partida) return { ok: false, erro: 'PARTIDA_INEXISTENTE' }
    if (!tokensIguais(partida.token, token)) return { ok: false, erro: 'NAO_AUTORIZADO' }
    partida.ultimaAtividade = this.#relogio()
    return { ok: true }
  }

  estado(partidaId: string): EstadoPartida | null {
    return this.#partidas.get(partidaId)?.estado ?? null
  }

  executar(partidaId: string, acao: Acao): ResultadoExecutar {
    const partida = this.#partidas.get(partidaId)
    if (!partida) return { ok: false, erro: 'PARTIDA_INEXISTENTE' }
    const resultado = this.#aplicar(partida, acao)
    if (resultado.ok) partida.ultimaAtividade = this.#relogio()
    return resultado
  }

  /** Regista um ouvinte de mudanças de estado. Devolve a função para cancelar. */
  subscrever(partidaId: string, ouvinte: Ouvinte): (() => void) | null {
    const partida = this.#partidas.get(partidaId)
    if (!partida) return null
    partida.ouvintes.add(ouvinte)
    return () => partida.ouvintes.delete(ouvinte)
  }

  /** Remove partidas sem atividade há mais do que o limite. Devolve os ids removidos. */
  limparInativas(): string[] {
    const limite = this.#relogio() - this.#inatividadeMaxMs
    const removidas: string[] = []
    for (const partida of this.#partidas.values()) {
      if (partida.ultimaAtividade > limite) continue
      this.#remover(partida)
      removidas.push(partida.id)
    }
    return removidas
  }

  /** Cancela todos os temporizadores e esquece as partidas. */
  encerrar(): void {
    for (const partida of [...this.#partidas.values()]) this.#remover(partida)
  }

  #aplicar(partida: Partida, acao: Acao): ResultadoExecutar {
    const resultado = aplicar(partida.estado, acao, {
      agora: this.#relogio(),
      dicionario: partida.tema.indice,
    })
    if (!resultado.ok) return resultado

    partida.estado = resultado.estado
    this.#programarTemporizador(partida)
    this.#notificar(partida)
    return resultado
  }

  #programarTemporizador(partida: Partida): void {
    partida.cancelarTemporizador?.()
    partida.cancelarTemporizador = null

    const { prazo, seq } = partida.estado
    if (prazo === null) return

    const espera = Math.max(0, prazo - this.#relogio())
    partida.cancelarTemporizador = this.#agendador.agendar(espera, () => {
      partida.cancelarTemporizador = null
      if (this.#partidas.get(partida.id) !== partida || partida.estado.seq !== seq) return
      const r = this.#aplicar(partida, { tipo: 'TEMPO_ESGOTADO', seq })
      // O temporizador pode disparar ligeiramente antes do prazo: volta a agendar.
      if (!r.ok && r.erro === 'PRAZO_NAO_ATINGIDO') this.#programarTemporizador(partida)
    })
  }

  #notificar(partida: Partida): void {
    for (const ouvinte of partida.ouvintes) {
      try {
        ouvinte(partida.estado)
      } catch (erro) {
        console.error('Erro num ouvinte da partida', partida.id, erro)
      }
    }
  }

  #remover(partida: Partida): void {
    partida.cancelarTemporizador?.()
    partida.cancelarTemporizador = null
    partida.ouvintes.clear()
    this.#partidas.delete(partida.id)
  }
}

function tokensIguais(esperado: string, recebido: string): boolean {
  const a = Buffer.from(esperado)
  const b = Buffer.from(recebido)
  return a.length === b.length && timingSafeEqual(a, b)
}
