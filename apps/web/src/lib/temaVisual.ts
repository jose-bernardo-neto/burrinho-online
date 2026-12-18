import { useEffect, useState } from 'react'

export type IdTema = 'arcada' | 'oceano' | 'minimal'

export interface TemaVisual {
  id: IdTema
  nome: string
  descricao: string
  /** Amostras para o seletor: fundo, primária, detalhe. */
  cores: [string, string, string]
}

/** Cor da barra do sistema (meta theme-color) = fundo da página de cada tema. */
export const COR_BARRA: Record<IdTema, string> = {
  oceano: '#f1f5fb',
  arcada: '#060607',
  minimal: '#000000',
}

export const TEMAS: readonly TemaVisual[] = [
  {
    id: 'oceano',
    nome: 'Oceano',
    descricao: 'Branco e azul, letra limpa',
    cores: ['#ffffff', '#2563eb', '#0ea5e9'],
  },
  {
    id: 'arcada',
    nome: 'Arcada',
    descricao: 'Vermelho, preto e amarelo',
    cores: ['#060607', '#e5192b', '#ffd23f'],
  },
  {
    id: 'minimal',
    nome: 'Minimal',
    descricao: 'Preto e branco, estilo Vercel',
    cores: ['#000000', '#ededed', '#737373'],
  },
]

/** Tema de quem ainda não escolheu nenhum. */
export const TEMA_PADRAO: IdTema = 'oceano'

/** A mesma chave é lida por /public/tema.js antes do React (evita o flash). */
const CHAVE = 'burrinho:tema-visual'
const EVENTO = 'burrinho:tema-visual'

const valido = (x: unknown): x is IdTema => TEMAS.some((t) => t.id === x)

export function lerTema(): IdTema {
  try {
    const guardado = localStorage.getItem(CHAVE)
    return valido(guardado) ? guardado : TEMA_PADRAO
  } catch {
    return TEMA_PADRAO
  }
}

export function aplicarTema(id: IdTema) {
  document.documentElement.dataset.tema = id
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COR_BARRA[id])
  try {
    localStorage.setItem(CHAVE, id)
  } catch {
    // Sem localStorage (modo privado): o tema fica só nesta página.
  }
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: id }))
}

/** Tema atual, sincronizado entre componentes (e entre separadores). */
export function useTemaVisual(): [IdTema, (id: IdTema) => void] {
  const [tema, setTema] = useState<IdTema>(lerTema)
  useEffect(() => {
    const atualizar = () => setTema(lerTema())
    window.addEventListener(EVENTO, atualizar)
    window.addEventListener('storage', atualizar)
    return () => {
      window.removeEventListener(EVENTO, atualizar)
      window.removeEventListener('storage', atualizar)
    }
  }, [])
  return [tema, aplicarTema]
}
