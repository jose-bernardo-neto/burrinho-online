import type { EstadoPartida } from '@burrinho/shared'
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { escolherFrase, FRASES_ELIMINACAO, PROVOCACOES } from '../lib/textos.ts'

const EMOJIS = ['😂', '🤭', '🐴', '😬', '🔥', '💀', '🤣'] as const
const DURACAO_MS = 3600

interface Reacao {
  id: number
  emoji: string
  frase: string
  alvo: string
  esquerda: number
  atraso: number
  deriva: string
}

/**
 * Reações a flutuar no canto, ao estilo das reações de uma videochamada: não tapam
 * nada nem se clicam. Aparecem quando alguém leva uma letra, e são mais quanto mais
 * letras essa pessoa já tem.
 */
export function Reacoes({ partida }: { partida: EstadoPartida | null }) {
  const [reacoes, setReacoes] = useState<Reacao[]>([])
  const anterior = useRef<EstadoPartida | null>(null)
  const proximoId = useRef(0)

  useEffect(() => {
    const antes = anterior.current
    anterior.current = partida
    // Ao entrar ou retomar não se provoca ninguém.
    if (!antes || !partida || antes.seq === partida.seq) return
    if (antes.fase === 'RESULTADO' || antes.fase === 'FIM') return
    if (partida.fase !== 'RESULTADO' && partida.fase !== 'FIM') return

    const pen = partida.resultado?.penalizacao
    if (!pen) return
    const jogador = partida.jogadores[pen.jogador]
    if (!jogador) return

    const frases = pen.eliminado ? FRASES_ELIMINACAO : PROVOCACOES
    const quantas = pen.eliminado ? 6 : Math.min(1 + jogador.penalizacoes, 5)
    const novas = Array.from({ length: quantas }, (_, k): Reacao => {
      const semente = partida.seq * 31 + k
      return {
        id: proximoId.current++,
        emoji: escolherFrase(EMOJIS, semente),
        frase: escolherFrase(frases, semente + k),
        alvo: jogador.iniciais,
        esquerda: 2 + ((k * 7) % 5) * 6 + Math.random() * 4,
        atraso: k * 380,
        deriva: `${(Math.random() - 0.5) * 80}px`,
      }
    })
    setReacoes((atuais) => [...atuais, ...novas])

    const ids = new Set(novas.map((r) => r.id))
    const fim = DURACAO_MS + quantas * 380
    // Sem cleanup: uma nova jogada não pode cancelar a limpeza destas reações.
    setTimeout(() => setReacoes((atuais) => atuais.filter((r) => !ids.has(r.id))), fim)
  }, [partida])

  if (reacoes.length === 0) return null
  return (
    <div className="pointer-events-none fixed inset-0 z-[58] overflow-hidden" aria-hidden>
      {reacoes.map((r) => (
        <div
          key={r.id}
          className="absolute bottom-4 flex animate-reacao flex-col items-center gap-1 opacity-0"
          style={
            {
              left: `${r.esquerda}%`,
              animationDelay: `${r.atraso}ms`,
              animationDuration: `${DURACAO_MS}ms`,
              '--deriva': r.deriva,
            } as CSSProperties
          }
        >
          <span className="text-5xl drop-shadow-[0_4px_12px_rgb(0_0_0/0.6)]">{r.emoji}</span>
          <span className="whitespace-nowrap rounded-full border border-rubi-500/50 bg-breu-900/90 px-3 py-1 text-center font-display text-sm text-tinta shadow-lg">
            {r.frase}
          </span>
          <span className="font-display text-ouro-400 text-xs">para {r.alvo}</span>
        </div>
      ))}
    </div>
  )
}
