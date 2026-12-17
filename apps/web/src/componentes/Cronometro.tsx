import { faHourglassHalf, faInfinity } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useRef } from 'react'
import { tocar } from '../lib/sons.ts'

interface Props {
  /** ms que faltam; `null` = sem cronómetro. */
  restante: number | null
  totalSeg: number | null
}

const URGENTE_SEG = 5

/** Barra de tempo com contagem; nos últimos segundos pulsa e faz tique. */
export function Cronometro({ restante, totalSeg }: Props) {
  const segundos = restante === null ? null : Math.ceil(restante / 1000)
  const ultimoTique = useRef<number | null>(null)

  useEffect(() => {
    if (segundos === null || segundos > URGENTE_SEG || segundos === 0) return
    if (ultimoTique.current !== segundos) {
      ultimoTique.current = segundos
      tocar('tique')
    }
  }, [segundos])

  if (restante === null || totalSeg === null || segundos === null) {
    return (
      <div className="flex items-center justify-center gap-2 font-display text-breu-400 text-sm uppercase">
        <FontAwesomeIcon icon={faInfinity} /> Sem limite de tempo
      </div>
    )
  }

  const fracao = Math.min(1, restante / (totalSeg * 1000))
  const urgente = segundos <= URGENTE_SEG

  return (
    <div className="flex w-full max-w-xl items-center gap-4" role="timer" aria-live="off">
      <span
        className={`flex w-20 items-center justify-end gap-2 font-display text-3xl tabular-nums ${
          urgente ? 'animate-urgente text-rubi-400' : 'text-breu-100'
        }`}
      >
        <FontAwesomeIcon icon={faHourglassHalf} className="text-lg text-ouro-400" />
        {segundos}
      </span>
      <div className="h-3 flex-1 overflow-hidden rounded-full border border-breu-700 bg-breu-900">
        <div
          className={`h-full rounded-full transition-[width] duration-100 ease-linear ${
            urgente
              ? 'bg-rubi-400 shadow-[0_0_14px_var(--color-rubi-400)]'
              : 'bg-gradient-to-r from-rubi-600 to-rubi-400'
          }`}
          style={{ width: `${fracao * 100}%` }}
        />
      </div>
    </div>
  )
}
