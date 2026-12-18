import type { ReactNode } from 'react'
import { useASair } from './Presenca.tsx'

interface Props {
  children: ReactNode
  largura?: string
  rotulo: string
}

/**
 * Camada desfocada sobre o ecrã com um painel central. Entra e sai com desfoque
 * e escala; para animar a saída, envolver numa <Presenca>.
 */
export function Modal({ children, largura = 'max-w-lg', rotulo }: Props) {
  const aSair = useASair()
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={rotulo}
      inert={aSair || undefined}
      className={`fixed inset-0 z-50 grid place-items-center bg-breu-950/55 p-4 backdrop-blur-xl ${
        aSair ? 'animate-esvanecer' : 'animate-desvanecer'
      }`}
    >
      <div
        className={`painel filete-ouro max-h-[calc(100dvh-2rem)] w-full overflow-y-auto p-5 sm:p-8 ${largura} ${aSair ? 'animate-sair' : 'animate-entrar'}`}
      >
        {children}
      </div>
    </div>
  )
}
