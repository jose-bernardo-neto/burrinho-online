import type { ReactNode } from 'react'

interface Props {
  children: ReactNode
  largura?: string
  rotulo: string
}

/** Camada sobre o jogo com um painel central animado. */
export function Modal({ children, largura = 'max-w-lg', rotulo }: Props) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={rotulo}
      className="fixed inset-0 z-50 grid place-items-center bg-breu-950/80 p-4 backdrop-blur-sm"
    >
      <div className={`painel filete-ouro w-full animate-entrar p-8 ${largura}`}>{children}</div>
    </div>
  )
}
