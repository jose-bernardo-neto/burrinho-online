import { type EstadoPartida, validarLetra } from '@burrinho/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ErroRecebido } from './usePartida.ts'

interface Jogada {
  letra: string
  fechar: boolean
}

/**
 * Letra em pré-visualização e envio de jogadas.
 *
 * Tudo o que os eventos de teclado leem vive em refs, para que teclas muito rápidas
 * (antes de o React voltar a renderizar) não usem valores antigos. As jogadas
 * confirmadas entram numa fila e são enviadas uma a uma: a seguinte só parte quando
 * o servidor responde com um `seq` novo, para não ser recusada como desatualizada.
 */
export function useEntradaJogada(
  partida: EstadoPartida | null,
  jogarLetra: (letra: string, fechar: boolean) => void,
  ultimoErro: ErroRecebido | null,
) {
  const [previa, setPrevia] = useState<string | null>(null)
  const previaRef = useRef<string | null>(null)
  const partidaRef = useRef(partida)
  /** Seq em que a última jogada foi enviada (à espera de resposta). */
  const enviadaEm = useRef<number | null>(null)
  /** Letra enviada e ainda não refletida na mesa. */
  const emVoo = useRef('')
  const fila = useRef<Jogada[]>([])

  const mudarPrevia = useCallback((letra: string | null) => {
    previaRef.current = letra
    setPrevia(letra)
  }, [])

  const despachar = useCallback(() => {
    const p = partidaRef.current
    if (p?.fase !== 'JOGADA' || enviadaEm.current === p.seq) return
    const proxima = fila.current.shift()
    if (!proxima) return
    enviadaEm.current = p.seq
    emVoo.current = proxima.letra
    jogarLetra(proxima.letra, proxima.fechar)
  }, [jogarLetra])

  useEffect(() => {
    const anterior = partidaRef.current
    partidaRef.current = partida
    if (anterior?.seq !== partida?.seq) emVoo.current = ''
    if (partida && partida.fase !== 'JOGADA') {
      fila.current = []
      mudarPrevia(null)
      return
    }
    despachar()
  }, [partida, despachar, mudarPrevia])

  useEffect(() => {
    if (!ultimoErro) return
    // A jogada enviada foi recusada: descarta a fila para não acumular erros.
    enviadaEm.current = null
    emVoo.current = ''
    fila.current = []
  }, [ultimoErro])

  /** Escolhe a letra a pré-visualizar. Devolve `false` se não for válida agora. */
  const escolher = useCallback(
    (letra: string): boolean => {
      const p = partidaRef.current
      if (p?.fase !== 'JOGADA') return false
      const mesaPrevista = p.mesa + emVoo.current + fila.current.map((j) => j.letra).join('')
      if (validarLetra(mesaPrevista, letra, p.config.exigirAcentos)) return false
      mudarPrevia(letra)
      return true
    },
    [mudarPrevia],
  )

  /** Confirma a letra em pré-visualização. Devolve `false` se não havia letra. */
  const confirmar = useCallback(
    (fechar: boolean): boolean => {
      const letra = previaRef.current
      if (!letra) return false
      mudarPrevia(null)
      fila.current.push({ letra, fechar })
      despachar()
      return true
    },
    [mudarPrevia, despachar],
  )

  const apagar = useCallback(() => mudarPrevia(null), [mudarPrevia])

  return { previa, escolher, confirmar, apagar }
}
