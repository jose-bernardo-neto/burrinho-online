import { type Configuracao, criarIndice } from '@burrinho/shared'
import { CaixaEmailMemoria } from '../adaptadores/email/memoria.ts'
import { armazenamentoMemoria } from '../adaptadores/memoria/armazenamento.ts'
import { criarApp } from '../app.ts'
import { type ConfigAuth, configAuthDoAmbiente, criarAuth } from '../auth/auth.ts'
import { abrirBase, type BaseDados } from '../db/ligacao.ts'
import type { TemaCarregado } from '../dicionario/carregar.ts'
import type { RegrasLimite } from '../http/limitador.ts'
import type { Agendador, Relogio } from '../partidas/agendador.ts'
import { type DadosPartida, GestorPartidas } from '../partidas/gestor.ts'
import type { Armazenamento, ColecaoVersionada } from '../portas/armazenamento.ts'
import { type DadosSala, GestorSalas } from '../salas/gestor-salas.ts'

export const ORIGEM_TESTE = 'http://localhost:5173'

export interface OpcoesMontarApp {
  temas?: ReadonlyMap<string, TemaCarregado>
  relogio?: Relogio
  agendador?: Agendador
  pastaEstaticos?: string | null
  configAuth?: Partial<ConfigAuth>
  regrasLimite?: RegrasLimite | null
  /** Por omissão, em memória. Duas apps com o mesmo Redis simulam duas instâncias. */
  armazenamento?: Armazenamento
  /** Base partilhada (várias instâncias); por omissão, uma nova em memória. */
  db?: BaseDados
  caixa?: CaixaEmailMemoria
}

/**
 * App completa com Better Auth (sem rate limit), gestores e caixa de email em
 * memória (exposta em /api/dev/emails, como em desenvolvimento).
 */
export function montarApp(opcoes: OpcoesMontarApp = {}) {
  const temas = opcoes.temas ?? temasTeste()
  const db = opcoes.db ?? abrirBase(':memory:')
  const caixa = opcoes.caixa ?? new CaixaEmailMemoria()
  const armazenamento = opcoes.armazenamento ?? armazenamentoMemoria()
  const ligacoesConta: { salas?: GestorSalas } = {}
  const configAuth: ConfigAuth = {
    ...configAuthDoAmbiente({ BETTER_AUTH_URL: ORIGEM_TESTE }),
    aoLigarConta: (antigo, novo) => ligacoesConta.salas?.transferirUtilizador(antigo, novo),
    limitarTaxa: false,
    ...opcoes.configAuth,
  }
  const auth = criarAuth(db, configAuth, { email: caixa, contadores: armazenamento.contadores })
  const gestor = new GestorPartidas({
    temas,
    repositorio: armazenamento.partidas as ColecaoVersionada<DadosPartida>,
    barramento: armazenamento.barramento,
    relogio: opcoes.relogio,
    agendador: opcoes.agendador,
  })
  const salas = new GestorSalas({
    partidas: gestor,
    repositorio: armazenamento.salas as ColecaoVersionada<DadosSala>,
    presencas: armazenamento.presencas,
    barramento: armazenamento.barramento,
    relogio: opcoes.relogio,
  })
  ligacoesConta.salas = salas
  const app = criarApp({
    temas,
    gestor,
    salas,
    auth,
    configAuth,
    contadores: armazenamento.contadores,
    relogio: opcoes.relogio,
    pastaEstaticos: opcoes.pastaEstaticos ?? null,
    regrasLimite: opcoes.regrasLimite ?? null,
    caixaDev: caixa,
  })
  return { app, gestor, salas, auth, db, configAuth, caixa, armazenamento }
}

/** Temas pequenos e em memória, sem base de dados. */
export function temasTeste(): Map<string, TemaCarregado> {
  const entradas = [
    { id: 'paises:brasil', grafias: ['Brasil'] as [string] },
    { id: 'paises:peru', grafias: ['Peru'] as [string] },
    { id: 'paises:irao', grafias: ['Irão', 'Irã'] as [string, string] },
  ]
  return new Map([
    [
      'paises',
      {
        slug: 'paises',
        nome: 'Países',
        totalEntradas: entradas.length,
        indice: criarIndice(entradas),
      },
    ],
  ])
}

export function configTeste(extra: Partial<Configuracao> = {}): Configuracao {
  return {
    tema: 'paises',
    jogadores: ['AA', 'BB', 'CC'],
    exigirAcentos: false,
    tempoJogadaSeg: 15,
    tempoInterrogacaoSeg: 20,
    ...extra,
  }
}

interface Tarefa {
  em: number
  tarefa: () => void
  ativa: boolean
}

/** Relógio e agendador controlados manualmente. */
export function tempoFalso(inicio = 1_000_000) {
  let agora = inicio
  const tarefas: Tarefa[] = []

  const agendador: Agendador = {
    agendar(espera, tarefa) {
      const t: Tarefa = { em: agora + espera, tarefa, ativa: true }
      tarefas.push(t)
      return () => {
        t.ativa = false
      }
    },
  }

  const proximaVencida = (limite: number) =>
    tarefas.filter((t) => t.ativa && t.em <= limite).sort((a, b) => a.em - b.em)[0]

  return {
    relogio: () => agora,
    agendador,
    /** Avança o relógio, executando por ordem as tarefas que vencem pelo caminho. */
    avancar(ms: number) {
      const alvo = agora + ms
      for (let t = proximaVencida(alvo); t; t = proximaVencida(alvo)) {
        agora = Math.max(agora, t.em)
        t.ativa = false
        t.tarefa()
      }
      agora = alvo
    },
    /** Executa já todas as tarefas pendentes, sem mexer no relógio (simula disparo antecipado). */
    dispararJa() {
      for (const t of tarefas.filter((x) => x.ativa)) {
        t.ativa = false
        t.tarefa()
      }
    },
    pendentes: () => tarefas.filter((t) => t.ativa).map((t) => t.em),
  }
}

/** Deixa correr as promessas pendentes (temporizadores e avisos são assíncronos). */
export const assentar = () => new Promise<void>((ok) => setTimeout(ok, 1))
