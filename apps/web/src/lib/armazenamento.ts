import type { Configuracao } from '@burrinho/shared'

export interface Sessao {
  partidaId: string
  token: string
}

const CHAVE_SESSAO = 'burrinho:sessao'
const CHAVE_CONFIG = 'burrinho:ultima-config'
const CHAVE_SOM = 'burrinho:som'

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

export const lerUltimaConfig = () => ler<Configuracao>(CHAVE_CONFIG)
export const gravarUltimaConfig = (c: Configuracao) => gravar(CHAVE_CONFIG, c)

export const lerSomLigado = () => ler<boolean>(CHAVE_SOM) ?? true
export const gravarSomLigado = (ligado: boolean) => gravar(CHAVE_SOM, ligado)
