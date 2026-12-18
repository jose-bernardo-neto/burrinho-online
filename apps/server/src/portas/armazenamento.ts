/**
 * Portas de saída do estado ao vivo (salas, partidas, presenças e contadores).
 * Há um adaptador em memória (uma instância) e outro em Redis (várias instâncias
 * a partilhar o estado). Todas as operações são assíncronas por causa do Redis.
 */

export interface Registo<T> {
  dados: T
  /** Incrementa a cada gravação: serve de compare-and-set entre instâncias. */
  versao: number
  /** Última atividade (ms epoch), para a limpeza de inativos. */
  atividade: number
  /** Dono opcional (ex.: anfitrião da sala), indexado para `idsDoDono`. */
  dono: string | null
}

export interface OpcoesGuardar {
  /** 0 = criar (só se não existir); n = só grava se a versão guardada for n. */
  versaoEsperada: number
  atividade: number
  dono?: string | null
}

/** Coleção de documentos JSON com versão (concorrência otimista). */
export interface ColecaoVersionada<T> {
  obter(id: string): Promise<Registo<T> | null>
  /** Devolve a nova versão, ou `null` se houve conflito (outra escrita pelo meio). */
  guardar(id: string, dados: T, opcoes: OpcoesGuardar): Promise<number | null>
  /** Atualiza só a atividade (sem mexer na versão). */
  tocar(id: string, atividade: number): Promise<void>
  apagar(id: string): Promise<void>
  ids(): Promise<string[]>
  idsDoDono(dono: string): Promise<string[]>
}

export type OuvinteCanal = (mensagem: string) => void

/** Publicação/subscrição entre instâncias (avisos de mudança). */
export interface Barramento {
  publicar(canal: string, mensagem: string): Promise<void>
  /** Devolve a função para cancelar a subscrição. */
  subscrever(canal: string, ouvinte: OuvinteCanal): Promise<() => Promise<void>>
}

/** Contadores de janela fixa (rate limit partilhado entre instâncias). */
export interface Contadores {
  /** Incrementa e devolve o total na janela atual (que começa no 1.º incremento). */
  incrementar(chave: string, janelaMs: number): Promise<number>
}

/** Quem está ligado a quê (ex.: utilizadores ligados por WebSocket a uma sala). */
export interface Presencas {
  alterar(grupo: string, membro: string, delta: number): Promise<void>
  ligados(grupo: string): Promise<Set<string>>
  apagar(grupo: string): Promise<void>
}

export interface Armazenamento {
  partidas: ColecaoVersionada<unknown>
  salas: ColecaoVersionada<unknown>
  presencas: Presencas
  barramento: Barramento
  contadores: Contadores
  /** Fecha ligações (Redis). */
  fechar(): Promise<void>
}
