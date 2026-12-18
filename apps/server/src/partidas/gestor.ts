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
import { BarramentoMemoria, ColecaoMemoria } from '../adaptadores/memoria/armazenamento.ts'
import type { TemaCarregado } from '../dicionario/carregar.ts'
import type { Barramento, ColecaoVersionada } from '../portas/armazenamento.ts'
import { type Agendador, agendadorReal, type Relogio, relogioReal } from './agendador.ts'

export const INATIVIDADE_MAX_MS = 6 * 60 * 60 * 1000
/** Tentativas de compare-and-set antes de desistir (só há conflito com várias escritas). */
const MAX_TENTATIVAS = 10

export type Ouvinte = (estado: EstadoPartida) => void

export type ErroAcesso = 'PARTIDA_INEXISTENTE' | 'NAO_AUTORIZADO'

export type ResultadoCriar =
  | { ok: true; partidaId: string; token: string }
  | { ok: false; erros: (ErroConfiguracao | 'TEMA_INEXISTENTE')[] }

export type ResultadoExecutar =
  { ok: true; estado: EstadoPartida } | { ok: false; erro: CodigoErro | 'PARTIDA_INEXISTENTE' }

/** O que fica guardado (memória ou Redis) por partida. */
export interface DadosPartida {
  token: string
  tema: string
  estado: EstadoPartida
}

export interface OpcoesGestor {
  temas: ReadonlyMap<string, TemaCarregado>
  /** Onde vivem as partidas (por omissão, em memória). */
  repositorio?: ColecaoVersionada<DadosPartida>
  /** Avisos de mudança entre instâncias (por omissão, em memória). */
  barramento?: Barramento
  relogio?: Relogio
  agendador?: Agendador
  inatividadeMaxMs?: number
}

interface Temporizador {
  seq: number
  cancelar: () => void
}

interface Subscricao {
  ouvintes: Set<Ouvinte>
  cancelar: Promise<() => Promise<void>>
}

const canal = (partidaId: string) => `partida:${partidaId}`

/**
 * Partidas ao vivo. O estado vive no repositório (memória ou Redis); cada ação
 * lê, aplica o motor e grava com compare-and-set, por isso várias instâncias
 * podem servir a mesma partida. As mudanças saem pelo barramento: cada instância
 * avisa os seus ouvintes e (re)programa o TEMPO_ESGOTADO; se duas dispararem, o
 * `seq` faz com que só uma conte.
 */
export class GestorPartidas {
  readonly #temas: ReadonlyMap<string, TemaCarregado>
  readonly #repositorio: ColecaoVersionada<DadosPartida>
  readonly #barramento: Barramento
  readonly #relogio: Relogio
  readonly #agendador: Agendador
  readonly #inatividadeMaxMs: number
  readonly #temporizadores = new Map<string, Temporizador>()
  readonly #subscricoes = new Map<string, Subscricao>()

  constructor(opcoes: OpcoesGestor) {
    this.#temas = opcoes.temas
    this.#repositorio = opcoes.repositorio ?? new ColecaoMemoria()
    this.#barramento = opcoes.barramento ?? new BarramentoMemoria()
    this.#relogio = opcoes.relogio ?? relogioReal
    this.#agendador = opcoes.agendador ?? agendadorReal
    this.#inatividadeMaxMs = opcoes.inatividadeMaxMs ?? INATIVIDADE_MAX_MS
  }

  async total(): Promise<number> {
    return (await this.#repositorio.ids()).length
  }

  async criar(config: Configuracao): Promise<ResultadoCriar> {
    const agora = this.#relogio()
    const tema = this.#temas.get(config.tema.trim())
    const criacao = criarPartida(config, agora)

    if (!tema || !criacao.ok) {
      const erros: (ErroConfiguracao | 'TEMA_INEXISTENTE')[] = criacao.ok ? [] : criacao.erros
      if (!tema && !erros.includes('TEMA_VAZIO')) erros.push('TEMA_INEXISTENTE')
      return { ok: false, erros }
    }

    const partidaId = crypto.randomUUID()
    const token = randomBytes(24).toString('base64url')
    await this.#repositorio.guardar(
      partidaId,
      { token, tema: tema.slug, estado: criacao.estado },
      { versaoEsperada: 0, atividade: agora },
    )
    this.#programarTemporizador(partidaId, criacao.estado)
    return { ok: true, partidaId, token }
  }

  /** Verifica id + token. Conta como atividade. */
  async aceder(
    partidaId: string,
    token: string,
  ): Promise<{ ok: true } | { ok: false; erro: ErroAcesso }> {
    const registo = await this.#repositorio.obter(partidaId)
    if (!registo) return { ok: false, erro: 'PARTIDA_INEXISTENTE' }
    if (!tokensIguais(registo.dados.token, token)) return { ok: false, erro: 'NAO_AUTORIZADO' }
    await this.#repositorio.tocar(partidaId, this.#relogio())
    return { ok: true }
  }

  temTema(slug: string): boolean {
    return this.#temas.has(slug.trim())
  }

  async ultimaAtividade(partidaId: string): Promise<number | null> {
    return (await this.#repositorio.obter(partidaId))?.atividade ?? null
  }

  async estado(partidaId: string): Promise<EstadoPartida | null> {
    return (await this.#repositorio.obter(partidaId))?.dados.estado ?? null
  }

  executar(partidaId: string, acao: Acao): Promise<ResultadoExecutar> {
    return this.#aplicar(partidaId, acao, acao.tipo !== 'TEMPO_ESGOTADO')
  }

  async apagar(partidaId: string): Promise<void> {
    this.#cancelarTemporizador(partidaId)
    await this.#repositorio.apagar(partidaId)
  }

  /**
   * Regista um ouvinte de mudanças de estado (desta ou de outra instância).
   * Devolve a função para cancelar, ou `null` se a partida não existe.
   */
  async subscrever(partidaId: string, ouvinte: Ouvinte): Promise<(() => void) | null> {
    if (!(await this.#repositorio.obter(partidaId))) return null

    let sub = this.#subscricoes.get(partidaId)
    if (!sub) {
      const ouvintes = new Set<Ouvinte>()
      sub = {
        ouvintes,
        cancelar: this.#barramento.subscrever(canal(partidaId), (mensagem) =>
          this.#aoMudar(partidaId, JSON.parse(mensagem) as EstadoPartida, ouvintes),
        ),
      }
      this.#subscricoes.set(partidaId, sub)
    }
    const atual = sub
    atual.ouvintes.add(ouvinte)
    await atual.cancelar
    return () => {
      atual.ouvintes.delete(ouvinte)
      if (atual.ouvintes.size > 0 || this.#subscricoes.get(partidaId) !== atual) return
      this.#subscricoes.delete(partidaId)
      void atual.cancelar.then((cancelar) => cancelar())
    }
  }

  /** Remove partidas sem atividade há mais do que o limite. Devolve os ids removidos. */
  async limparInativas(): Promise<string[]> {
    const limite = this.#relogio() - this.#inatividadeMaxMs
    const removidas: string[] = []
    for (const id of await this.#repositorio.ids()) {
      const registo = await this.#repositorio.obter(id)
      if (registo && registo.atividade > limite) continue
      await this.apagar(id)
      removidas.push(id)
    }
    return removidas
  }

  /** Cancela temporizadores e subscrições desta instância (o estado fica guardado). */
  encerrar(): void {
    for (const id of [...this.#temporizadores.keys()]) this.#cancelarTemporizador(id)
    for (const sub of this.#subscricoes.values()) {
      sub.ouvintes.clear()
      void sub.cancelar.then((cancelar) => cancelar())
    }
    this.#subscricoes.clear()
  }

  async #aplicar(
    partidaId: string,
    acao: Acao,
    contaAtividade: boolean,
  ): Promise<ResultadoExecutar> {
    for (let tentativa = 0; tentativa < MAX_TENTATIVAS; tentativa++) {
      const registo = await this.#repositorio.obter(partidaId)
      if (!registo) return { ok: false, erro: 'PARTIDA_INEXISTENTE' }
      const tema = this.#temas.get(registo.dados.tema)
      if (!tema) return { ok: false, erro: 'PARTIDA_INEXISTENTE' }

      const agora = this.#relogio()
      const resultado = aplicar(registo.dados.estado, acao, { agora, dicionario: tema.indice })
      if (!resultado.ok) return resultado

      const gravada = await this.#repositorio.guardar(
        partidaId,
        { ...registo.dados, estado: resultado.estado },
        {
          versaoEsperada: registo.versao,
          // Os timeouts não contam como atividade de um jogador.
          atividade: contaAtividade ? agora : registo.atividade,
        },
      )
      if (gravada === null) continue // Outra escrita pelo meio: tenta com o estado novo.

      this.#programarTemporizador(partidaId, resultado.estado)
      await this.#barramento.publicar(canal(partidaId), JSON.stringify(resultado.estado))
      return resultado
    }
    // Com o seq do motor, um conflito persistente só pode ser uma ação já ultrapassada.
    return { ok: false, erro: 'SEQ_DESATUALIZADO' }
  }

  #aoMudar(partidaId: string, estado: EstadoPartida, ouvintes: Set<Ouvinte>) {
    this.#programarTemporizador(partidaId, estado)
    for (const ouvinte of [...ouvintes]) {
      try {
        ouvinte(estado)
      } catch (erro) {
        console.error('Erro num ouvinte da partida', partidaId, erro)
      }
    }
  }

  #programarTemporizador(partidaId: string, estado: EstadoPartida): void {
    const atual = this.#temporizadores.get(partidaId)
    if (atual && atual.seq >= estado.seq) return
    this.#cancelarTemporizador(partidaId)

    const { prazo, seq } = estado
    if (prazo === null) return

    const espera = Math.max(0, prazo - this.#relogio())
    const cancelar = this.#agendador.agendar(espera, () => {
      if (this.#temporizadores.get(partidaId)?.seq !== seq) return
      this.#temporizadores.delete(partidaId)
      void this.#aplicar(partidaId, { tipo: 'TEMPO_ESGOTADO', seq }, false).then((r) => {
        // O temporizador pode disparar ligeiramente antes do prazo: volta a agendar.
        if (!r.ok && r.erro === 'PRAZO_NAO_ATINGIDO') {
          this.#programarTemporizador(partidaId, { ...estado, seq })
        }
      })
    })
    this.#temporizadores.set(partidaId, { seq, cancelar })
  }

  #cancelarTemporizador(partidaId: string) {
    this.#temporizadores.get(partidaId)?.cancelar()
    this.#temporizadores.delete(partidaId)
  }
}

function tokensIguais(esperado: string, recebido: string): boolean {
  const a = Buffer.from(esperado)
  const b = Buffer.from(recebido)
  return a.length === b.length && timingSafeEqual(a, b)
}
