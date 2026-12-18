import type { Configuracao } from '@burrinho/shared'

/** Partida local (pass-and-play): o token dá controlo de todos os jogadores. */
export interface Sessao {
  partidaId: string
  token: string
}

/** Como o cliente se liga ao jogo: partida local ou sala online. */
export type LigacaoJogo = ({ modo: 'local' } & Sessao) | { modo: 'sala'; codigo: string }

const CHAVE_SESSAO = 'burrinho:sessao'
const CHAVE_CONFIG = 'burrinho:ultima-config'
const CHAVE_SOM = 'burrinho:som'
const CHAVE_SALA = 'burrinho:sala'

function ler<T>(chave: string): T | null {
  try {
    const texto = localStorage.getItem(chave)
    return texto ? (JSON.parse(texto) as T) : null
  } catch {
    return null
  }
}

function gravar(chave: string, valor: unknown): void {
  try {
    if (valor === null) localStorage.removeItem(chave)
    else localStorage.setItem(chave, JSON.stringify(valor))
  } catch {
    // Armazenamento indisponível (modo privado, quota): o jogo continua sem retoma.
  }
}

export const lerSessao = () => ler<Sessao>(CHAVE_SESSAO)
export const gravarSessao = (s: Sessao | null) => gravar(CHAVE_SESSAO, s)

/** Código da última sala online (para retomar depois de recarregar). */
export const lerSala = () => ler<string>(CHAVE_SALA)
export const gravarSala = (codigo: string | null) => gravar(CHAVE_SALA, codigo)

export const lerUltimaConfig = () => ler<Configuracao>(CHAVE_CONFIG)
export const gravarUltimaConfig = (c: Configuracao) => gravar(CHAVE_CONFIG, c)

export const lerSomLigado = () => ler<boolean>(CHAVE_SOM) ?? true
export const gravarSomLigado = (ligado: boolean) => gravar(CHAVE_SOM, ligado)
