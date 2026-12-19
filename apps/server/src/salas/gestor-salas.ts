import { randomInt } from 'node:crypto'
import {
  type ErroSala,
  iniciaisValidas,
  MAX_JOGADORES,
  MIN_JOGADORES,
  normalizarIniciais,
  type PedidoCriarSala,
  type RegrasSala,
  type RespostaSala,
  type ResumoSala,
  type SalaPublica,
  validarConfiguracao,
} from '@burrinho/shared'
import {
  BarramentoMemoria,
  ColecaoMemoria,
  PresencasMemoria,
} from '../adaptadores/memoria/armazenamento.ts'
import type { Utilizador } from '../auth/auth.ts'
import type { Relogio } from '../partidas/agendador.ts'
import { relogioReal } from '../partidas/agendador.ts'
import type { GestorPartidas } from '../partidas/gestor.ts'
import type { Barramento, ColecaoVersionada, Presencas } from '../portas/armazenamento.ts'

/** Sem I, O, 0 e 1, para não haver confusões ao ditar o código. */
const ALFABETO_CODIGO = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const TAMANHO_CODIGO = 6
const MAX_TENTATIVAS = 10
export const INATIVIDADE_SALA_MAX_MS = 6 * 60 * 60 * 1000
export const MAX_SALAS_POR_UTILIZADOR = 3

interface Membro {
  utilizadorId: string
  iniciais: string
  convidado: boolean
}

/** O que fica guardado (memória ou Redis) por sala. */
export interface DadosSala {
  codigo: string
  anfitriaoId: string
  regras: RegrasSala
  membros: Membro[]
  partidaId: string | null
}

export type Resultado = RespostaSala

export interface OpcoesGestorSalas {
  partidas: GestorPartidas
  repositorio?: ColecaoVersionada<DadosSala>
  presencas?: Presencas
  barramento?: Barramento
  relogio?: Relogio
  inatividadeMaxMs?: number
  maxSalasPorUtilizador?: number
}

/** Normaliza o que o utilizador escreveu ("k7q-x2p" → "K7QX2P"). */
export const normalizarCodigo = (codigo: string): string =>
  codigo.toUpperCase().replace(/[^A-Z0-9]/g, '')

export function gerarCodigo(): string {
  let codigo = ''
  for (let i = 0; i < TAMANHO_CODIGO; i++)
    codigo += ALFABETO_CODIGO[randomInt(ALFABETO_CODIGO.length)]
  return codigo
}

const canal = (codigo: string) => `sala:${codigo}`

/** Uma alteração devolve um erro, ou `fechar`, ou nada (grava a sala alterada). */
type Alteracao = (sala: DadosSala) => ErroSala | 'fechar' | null

/**
 * Salas online: lobby (ESPERA) até o anfitrião começar; depois a partida vive no
 * GestorPartidas e a sala guarda quem é quem (índice por utilizador). O estado
 * vive no repositório (memória ou Redis) e cada mudança grava com compare-and-set
 * e avisa pelo barramento, por isso várias instâncias podem servir a mesma sala.
 */
export class GestorSalas {
  readonly #partidas: GestorPartidas
  readonly #repositorio: ColecaoVersionada<DadosSala>
  readonly #presencas: Presencas
  readonly #barramento: Barramento
  readonly #relogio: Relogio
  readonly #inatividadeMaxMs: number
  readonly #maxSalas: number

  constructor(opcoes: OpcoesGestorSalas) {
    this.#partidas = opcoes.partidas
    this.#repositorio = opcoes.repositorio ?? new ColecaoMemoria()
    this.#presencas = opcoes.presencas ?? new PresencasMemoria()
    this.#barramento = opcoes.barramento ?? new BarramentoMemoria()
    this.#relogio = opcoes.relogio ?? relogioReal
    this.#inatividadeMaxMs = opcoes.inatividadeMaxMs ?? INATIVIDADE_SALA_MAX_MS
    this.#maxSalas = opcoes.maxSalasPorUtilizador ?? MAX_SALAS_POR_UTILIZADOR
  }

  async total(): Promise<number> {
    return (await this.#repositorio.ids()).length
  }

  async criar(utilizador: Utilizador, pedido: PedidoCriarSala): Promise<Resultado> {
    if (utilizador.anonimo) return { ok: false, erro: 'CONTA_NECESSARIA' }
    const abertas = await this.#repositorio.idsDoDono(utilizador.id)
    if (abertas.length >= this.#maxSalas) return { ok: false, erro: 'SALAS_EXCESSIVAS' }

    const iniciais = normalizarIniciais(pedido.iniciais)
    if (!iniciaisValidas(iniciais)) return { ok: false, erro: 'INICIAIS_INVALIDAS' }

    const regras: RegrasSala = {
      tema: pedido.tema.trim(),
      exigirAcentos: pedido.exigirAcentos,
      tempoJogadaSeg: pedido.tempoJogadaSeg,
      tempoInterrogacaoSeg: pedido.tempoInterrogacaoSeg,
    }
    // Valida as regras já agora, com jogadores fictícios.
    const erros = validarConfiguracao({ ...regras, jogadores: ['AA', 'BB'] })
    if (erros.length > 0) return { ok: false, erro: 'REGRAS_INVALIDAS', detalhes: erros }
    if (!this.#partidas.temTema(regras.tema)) {
      return { ok: false, erro: 'REGRAS_INVALIDAS', detalhes: ['TEMA_INEXISTENTE'] }
    }

    for (let tentativa = 0; tentativa < MAX_TENTATIVAS; tentativa++) {
      const sala: DadosSala = {
        codigo: gerarCodigo(),
        anfitriaoId: utilizador.id,
        regras,
        membros: [{ utilizadorId: utilizador.id, iniciais, convidado: false }],
        partidaId: null,
      }
      // Versão 0 = só cria se o código estiver livre.
      const gravada = await this.#repositorio.guardar(sala.codigo, sala, {
        versaoEsperada: 0,
        atividade: this.#relogio(),
        dono: utilizador.id,
      })
      if (gravada !== null) return this.#resposta(sala, utilizador.id)
    }
    throw new Error('Não foi possível gerar um código de sala livre')
  }

  /** Salas abertas por este utilizador (como anfitrião), da mais recente para a mais antiga. */
  async minhas(utilizadorId: string): Promise<ResumoSala[]> {
    const salas: ResumoSala[] = []
    for (const codigo of await this.#repositorio.idsDoDono(utilizadorId)) {
      const registo = await this.#repositorio.obter(codigo)
      if (!registo || registo.dados.anfitriaoId !== utilizadorId) continue
      salas.push({ ...(await this.#publica(registo.dados)), atividade: registo.atividade })
    }
    return salas.sort((a, b) => b.atividade - a.atividade)
  }

  get maximoSalas(): number {
    return this.#maxSalas
  }

  /** O anfitrião fecha a sala à mão (esteja à espera ou em jogo); todos os ligados saem. */
  async encerrar(
    codigo: string,
    anfitriaoId: string,
  ): Promise<{ ok: true } | { ok: false; erro: ErroSala }> {
    const id = normalizarCodigo(codigo)
    const registo = await this.#repositorio.obter(id)
    if (!registo) return { ok: false, erro: 'SALA_INEXISTENTE' }
    if (registo.dados.anfitriaoId !== anfitriaoId) return { ok: false, erro: 'NAO_E_ANFITRIAO' }
    await this.#fechar(id)
    return { ok: true }
  }

  /** Vista pública da sala para um utilizador (ou para quem ainda não entrou). */
  async ver(codigo: string, utilizadorId: string | null): Promise<Resultado> {
    const registo = await this.#repositorio.obter(normalizarCodigo(codigo))
    if (!registo) return { ok: false, erro: 'SALA_INEXISTENTE' }
    return this.#resposta(registo.dados, utilizadorId)
  }

  entrar(codigo: string, utilizador: Utilizador, iniciaisPedidas: string): Promise<Resultado> {
    const iniciais = normalizarIniciais(iniciaisPedidas)
    return this.#alterar(codigo, utilizador.id, (sala) => {
      // Já é membro: entrar outra vez é inofensivo (ex.: recarregar a página).
      if (indiceDe(sala, utilizador.id) !== null) return null
      if (sala.partidaId) return 'SALA_EM_JOGO'
      if (sala.membros.length >= MAX_JOGADORES) return 'SALA_CHEIA'
      if (!iniciaisValidas(iniciais)) return 'INICIAIS_INVALIDAS'
      if (sala.membros.some((m) => m.iniciais === iniciais)) return 'INICIAIS_REPETIDAS'
      sala.membros.push({ utilizadorId: utilizador.id, iniciais, convidado: utilizador.anonimo })
      return null
    })
  }

  /** Sai do lobby. Se for o anfitrião, a sala passa ao membro seguinte (ou fecha). */
  sair(codigo: string, utilizadorId: string): Promise<Resultado> {
    return this.#alterar(codigo, utilizadorId, (sala) => {
      const indice = indiceDe(sala, utilizadorId)
      if (indice === null) return 'NAO_ESTA_NA_SALA'
      if (sala.partidaId) return 'SALA_EM_JOGO'

      sala.membros.splice(indice, 1)
      if (sala.anfitriaoId === utilizadorId) {
        const proximo = sala.membros.find((m) => !m.convidado)
        if (!proximo) return 'fechar'
        sala.anfitriaoId = proximo.utilizadorId
      }
      return null
    })
  }

  expulsar(codigo: string, anfitriaoId: string, iniciais: string): Promise<Resultado> {
    const alvo = normalizarIniciais(iniciais)
    return this.#alterar(codigo, anfitriaoId, (sala) => {
      if (sala.anfitriaoId !== anfitriaoId) return 'NAO_E_ANFITRIAO'
      if (sala.partidaId) return 'SALA_EM_JOGO'
      const indice = sala.membros.findIndex(
        (m) => m.iniciais === alvo && m.utilizadorId !== anfitriaoId,
      )
      if (indice === -1) return 'NAO_ESTA_NA_SALA'
      sala.membros.splice(indice, 1)
      return null
    })
  }

  async iniciar(codigo: string, anfitriaoId: string): Promise<Resultado> {
    const id = normalizarCodigo(codigo)
    for (let tentativa = 0; tentativa < MAX_TENTATIVAS; tentativa++) {
      const registo = await this.#repositorio.obter(id)
      if (!registo) return { ok: false, erro: 'SALA_INEXISTENTE' }
      const sala = registo.dados
      if (sala.anfitriaoId !== anfitriaoId) return { ok: false, erro: 'NAO_E_ANFITRIAO' }
      if (sala.partidaId) return { ok: false, erro: 'SALA_EM_JOGO' }
      if (sala.membros.length < MIN_JOGADORES) {
        return { ok: false, erro: 'JOGADORES_INSUFICIENTES' }
      }

      const criada = await this.#partidas.criar({
        ...sala.regras,
        jogadores: sala.membros.map((m) => m.iniciais),
      })
      if (!criada.ok) return { ok: false, erro: 'REGRAS_INVALIDAS', detalhes: criada.erros }

      const alterada = { ...sala, partidaId: criada.partidaId }
      const gravada = await this.#repositorio.guardar(id, alterada, {
        versaoEsperada: registo.versao,
        atividade: this.#relogio(),
      })
      if (gravada === null) {
        // A sala mudou entretanto (alguém entrou/saiu): a partida criada não serve.
        await this.#partidas.apagar(criada.partidaId)
        continue
      }
      await this.#avisar(id)
      return this.#resposta(alterada, anfitriaoId)
    }
    return { ok: false, erro: 'SALA_INEXISTENTE' }
  }

  /**
   * Um convidado anónimo que cria conta passa a ter outro id: as salas onde estava
   * passam para a conta nova (o Better Auth apaga o utilizador anónimo).
   */
  async transferirUtilizador(antigoId: string, novoId: string): Promise<void> {
    for (const codigo of await this.#repositorio.ids()) {
      const registo = await this.#repositorio.obter(codigo)
      if (!registo?.dados.membros.some((m) => m.utilizadorId === antigoId)) continue
      await this.#alterar(codigo, novoId, (sala) => {
        const membro = sala.membros.find((m) => m.utilizadorId === antigoId)
        // Se a conta nova já estava na mesma sala, fica a entrada mais antiga.
        if (!membro || sala.membros.some((m) => m.utilizadorId === novoId)) return null
        membro.utilizadorId = novoId
        membro.convidado = false
        if (sala.anfitriaoId === antigoId) sala.anfitriaoId = novoId
        return null
      })
    }
  }

  /** Índice do utilizador na partida da sala (ordem de entrada). */
  async indice(codigo: string, utilizadorId: string): Promise<number | null> {
    const registo = await this.#repositorio.obter(normalizarCodigo(codigo))
    return registo ? indiceDe(registo.dados, utilizadorId) : null
  }

  async partidaDe(codigo: string): Promise<string | null> {
    return (await this.#repositorio.obter(normalizarCodigo(codigo)))?.dados.partidaId ?? null
  }

  /** Regista uma ligação WS de um membro; devolve a função para a desligar. */
  async ligar(codigo: string, utilizadorId: string): Promise<() => Promise<void>> {
    const id = normalizarCodigo(codigo)
    await this.#presencas.alterar(id, utilizadorId, 1)
    await this.#avisar(id)
    let ligado = true
    return async () => {
      if (!ligado) return
      ligado = false
      await this.#presencas.alterar(id, utilizadorId, -1)
      await this.#avisar(id)
    }
  }

  /** Ouvinte de mudanças da sala (incluindo o fecho), vindas de qualquer instância. */
  async subscrever(codigo: string, ouvinte: () => void): Promise<(() => Promise<void>) | null> {
    const id = normalizarCodigo(codigo)
    if (!(await this.#repositorio.obter(id))) return null
    return this.#barramento.subscrever(canal(id), () => ouvinte())
  }

  /** Fecha salas sem atividade e salas cuja partida já não existe. */
  async limparInativas(): Promise<string[]> {
    const limite = this.#relogio() - this.#inatividadeMaxMs
    const fechadas: string[] = []
    for (const codigo of await this.#repositorio.ids()) {
      const registo = await this.#repositorio.obter(codigo)
      if (!registo) continue
      const { partidaId } = registo.dados
      const atividadePartida = partidaId ? await this.#partidas.ultimaAtividade(partidaId) : null
      const partidaPerdida = partidaId !== null && atividadePartida === null
      const ultima = Math.max(registo.atividade, atividadePartida ?? 0)
      if (partidaPerdida || ultima < limite) {
        await this.#fechar(codigo)
        fechadas.push(codigo)
      }
    }
    return fechadas
  }

  async #alterar(codigo: string, utilizadorId: string, alterar: Alteracao): Promise<Resultado> {
    const id = normalizarCodigo(codigo)
    for (let tentativa = 0; tentativa < MAX_TENTATIVAS; tentativa++) {
      const registo = await this.#repositorio.obter(id)
      if (!registo) return { ok: false, erro: 'SALA_INEXISTENTE' }
      const sala = structuredClone(registo.dados)
      const antes = JSON.stringify(sala)

      const r = alterar(sala)
      if (r === 'fechar') {
        await this.#fechar(id)
        return { ok: false, erro: 'SALA_INEXISTENTE' }
      }
      if (r) return { ok: false, erro: r }
      // Nada mudou (ex.: entrar de novo): não grava nem avisa.
      if (JSON.stringify(sala) === antes) return this.#resposta(sala, utilizadorId)

      const gravada = await this.#repositorio.guardar(id, sala, {
        versaoEsperada: registo.versao,
        atividade: this.#relogio(),
        dono: sala.anfitriaoId,
      })
      if (gravada === null) continue
      await this.#avisar(id)
      return this.#resposta(sala, utilizadorId)
    }
    return { ok: false, erro: 'SALA_INEXISTENTE' }
  }

  async #resposta(sala: DadosSala, utilizadorId: string | null): Promise<Resultado> {
    return {
      ok: true,
      sala: await this.#publica(sala),
      eu: utilizadorId ? indiceDe(sala, utilizadorId) : null,
    }
  }

  async #publica(sala: DadosSala): Promise<SalaPublica> {
    const ligados = await this.#presencas.ligados(sala.codigo)
    return {
      codigo: sala.codigo,
      estado: sala.partidaId ? 'JOGO' : 'ESPERA',
      regras: sala.regras,
      jogadores: sala.membros.map((m) => ({
        iniciais: m.iniciais,
        anfitriao: m.utilizadorId === sala.anfitriaoId,
        ligado: ligados.has(m.utilizadorId),
        convidado: m.convidado,
      })),
      partidaId: sala.partidaId,
    }
  }

  #avisar(codigo: string) {
    return this.#barramento.publicar(canal(codigo), 'mudou')
  }

  async #fechar(codigo: string) {
    await this.#repositorio.apagar(codigo)
    await this.#presencas.apagar(codigo)
    // Os ouvintes veem a sala desaparecer (o WS envia SALA_INEXISTENTE).
    await this.#avisar(codigo)
  }
}

function indiceDe(sala: DadosSala, utilizadorId: string): number | null {
  const i = sala.membros.findIndex((m) => m.utilizadorId === utilizadorId)
  return i === -1 ? null : i
}

export type { ErroSala }
