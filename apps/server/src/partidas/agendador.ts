/** Fonte de tempo (ms epoch). Injetável para testes. */
export type Relogio = () => number

/** Agenda uma tarefa e devolve a função que a cancela. Injetável para testes. */
export interface Agendador {
  agendar(esperaMs: number, tarefa: () => void): () => void
}

export const relogioReal: Relogio = () => Date.now()

export const agendadorReal: Agendador = {
  agendar(esperaMs, tarefa) {
    const id = setTimeout(tarefa, esperaMs)
    return () => clearTimeout(id)
  },
}
