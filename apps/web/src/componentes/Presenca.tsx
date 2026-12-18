import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react'

const ContextoSaida = createContext(false)

/** `true` enquanto o conteúdo está a sair (para trocar a animação de entrada pela de saída). */
export const useASair = () => useContext(ContextoSaida)

interface Props {
  visivel: boolean
  /** Duração da animação de saída. */
  duracaoMs?: number
  children: ReactNode
}

/**
 * Mantém o conteúdo montado durante a animação de saída. Quando `visivel` passa
 * a falso, continua a mostrar o último conteúdo (com as props de então) e avisa
 * os descendentes por `useASair()`; ao fim de `duracaoMs`, desmonta.
 */
export function Presenca({ visivel, duracaoMs = 260, children }: Props) {
  const ultimo = useRef<ReactNode>(null)
  const [montado, setMontado] = useState(visivel)
  if (visivel) ultimo.current = children

  useEffect(() => {
    if (visivel) {
      setMontado(true)
      return
    }
    if (!montado) return
    const t = setTimeout(() => {
      ultimo.current = null
      setMontado(false)
    }, duracaoMs)
    return () => clearTimeout(t)
  }, [visivel, montado, duracaoMs])

  if (!visivel && !montado) return null
  return (
    <ContextoSaida.Provider value={!visivel}>
      {visivel ? children : ultimo.current}
    </ContextoSaida.Provider>
  )
}
