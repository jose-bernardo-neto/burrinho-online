import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { tocar } from '../lib/sons.ts'

type Variante = 'primario' | 'secundario' | 'fantasma'
type Tamanho = 'sm' | 'md' | 'lg'

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  tamanho?: Tamanho
  icone?: IconDefinition
  /** Dica de atalho de teclado mostrada no botão (ex.: "Enter"). */
  atalho?: string
  semSom?: boolean
  children?: ReactNode
}

const VARIANTES: Record<Variante, string> = {
  primario:
    'text-white bg-gradient-to-b from-rubi-400 via-rubi-500 to-rubi-600 shadow-[0_5px_0_var(--color-rubi-900),0_10px_24px_rgb(229_25_43/0.35)] hover:brightness-110 active:translate-y-[3px] active:shadow-[0_2px_0_var(--color-rubi-900)]',
  secundario:
    'text-breu-100 bg-breu-800 border border-breu-600 shadow-[0_5px_0_var(--color-breu-950)] hover:border-rubi-500 hover:text-white active:translate-y-[3px] active:shadow-[0_2px_0_var(--color-breu-950)]',
  fantasma: 'text-breu-300 hover:text-white hover:bg-breu-800/70',
}

const TAMANHOS: Record<Tamanho, string> = {
  sm: 'h-9 px-3 text-sm gap-2 rounded-lg',
  md: 'h-12 px-5 text-base gap-2.5 rounded-xl',
  lg: 'h-16 px-8 text-xl gap-3 rounded-2xl',
}

export function Botao({
  variante = 'primario',
  tamanho = 'md',
  icone,
  atalho,
  semSom,
  className = '',
  children,
  onClick,
  type = 'button',
  ...resto
}: Props) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center font-display uppercase tracking-wide transition-[transform,filter,box-shadow,color,border-color] duration-100 disabled:pointer-events-none disabled:opacity-40 ${VARIANTES[variante]} ${TAMANHOS[tamanho]} ${className}`}
      onClick={(e) => {
        if (!semSom) tocar('clique')
        onClick?.(e)
      }}
      {...resto}
    >
      {icone && <FontAwesomeIcon icon={icone} />}
      {children}
      {atalho && (
        <kbd className="ml-1 rounded border border-white/20 bg-black/25 px-1.5 py-0.5 font-corpo text-[0.65em] font-semibold normal-case tracking-normal">
          {atalho}
        </kbd>
      )}
    </button>
  )
}
