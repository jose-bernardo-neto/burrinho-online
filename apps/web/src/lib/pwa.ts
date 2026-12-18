import { useEffect, useState } from 'react'

/**
 * Regista o service worker em qualquer build. No servidor de desenvolvimento do
 * Vite (`import.meta.hot` existe) não, porque a cache atrapalharia o HMR.
 */
export function registarServiceWorker() {
  if (import.meta.hot || !('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch((e) => {
      console.warn('Service worker não registado', e)
    })
  })
}

/** Evento do Chrome/Edge/Android que permite mostrar o pedido de instalação. */
interface EventoInstalar extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// O evento pode chegar antes de o React montar o botão: guarda-se aqui.
let pendente: EventoInstalar | null = null
const ouvintes = new Set<() => void>()
const avisar = () => {
  for (const f of ouvintes) f()
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    pendente = e as EventoInstalar
    avisar()
  })
  window.addEventListener('appinstalled', () => {
    pendente = null
    avisar()
  })
}

const emApp = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

const eIos = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

export type ModoInstalar = 'nenhum' | 'prompt' | 'ios'

/**
 * Como se pode instalar a app aqui: `prompt` (Chrome/Edge/Android, com o
 * diálogo nativo), `ios` (Safari: Partilhar → Adicionar ao ecrã principal) ou
 * `nenhum` (já instalada ou o browser não deixa).
 */
export function useInstalar(): { modo: ModoInstalar; instalar: () => Promise<void> } {
  const calcular = (): ModoInstalar => {
    if (emApp()) return 'nenhum'
    if (pendente) return 'prompt'
    return eIos() ? 'ios' : 'nenhum'
  }
  const [modo, setModo] = useState<ModoInstalar>(calcular)

  // biome-ignore lint/correctness/useExhaustiveDependencies: calcular lê só estado global
  useEffect(() => {
    const atualizar = () => setModo(calcular())
    ouvintes.add(atualizar)
    return () => {
      ouvintes.delete(atualizar)
    }
  }, [])

  const instalar = async () => {
    if (!pendente) return
    const evento = pendente
    await evento.prompt()
    await evento.userChoice
    pendente = null
    avisar()
  }
  return { modo, instalar }
}
