import { type Configuracao, criarIndice } from '@burrinho/shared'
import type { TemaCarregado } from '../dicionario/carregar.ts'
import type { Agendador } from '../partidas/agendador.ts'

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
