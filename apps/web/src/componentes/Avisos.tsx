import { faTriangleExclamation } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useCallback, useState } from 'react'

interface Aviso {
  id: number
  texto: string
}

const DURACAO_MS = 2600

/** Pequenas mensagens temporárias no topo do ecrã. */
export function useAvisos() {
  const [avisos, setAvisos] = useState<Aviso[]>([])

  const avisar = useCallback((texto: string) => {
    const id = Date.now() + Math.random()
    setAvisos((lista) => [...lista.slice(-2), { id, texto }])
    setTimeout(() => setAvisos((lista) => lista.filter((a) => a.id !== id)), DURACAO_MS)
  }, [])

  const elemento = (
    <div className="pointer-events-none fixed top-4 left-1/2 z-[60] flex -translate-x-1/2 flex-col items-center gap-2">
      {avisos.map((a) => (
        <div
          key={a.id}
          role="status"
          className="flex animate-entrar items-center gap-3 rounded-xl border border-rubi-500/60 bg-breu-900/95 px-5 py-3 font-semibold shadow-xl"
        >
          <FontAwesomeIcon icon={faTriangleExclamation} className="text-ouro-400" />
          {a.texto}
        </div>
      ))}
    </div>
  )

  return { avisar, elemento }
}
