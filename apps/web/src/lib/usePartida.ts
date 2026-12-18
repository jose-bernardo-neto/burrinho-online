import type {
  CodigoErroProtocolo,
  EstadoPartida,
  MensagemCliente,
  MensagemServidor,
  SalaPublica,
} from '@burrinho/shared'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { LigacaoJogo } from './armazenamento.ts'

export type EstadoLigacao = 'a-ligar' | 'ligado' | 'desligado'

export interface ErroRecebido {
  codigo: CodigoErroProtocolo
  /** Muda a cada erro, para que o mesmo código repetido também seja notado. */
  id: number
}

const ESPERAS_RECONEXAO_MS = [300, 800, 1500, 3000, 5000]
const ERROS_FATAIS: CodigoErroProtocolo[] = [
  'PARTIDA_INEXISTENTE',
  'NAO_AUTORIZADO',
  'SALA_INEXISTENTE',
  'NAO_ESTA_NA_SALA',
  'SEM_SESSAO',
]

/** Lê o seq do último estado recebido (a ref é estável, por isso não entra nas dependências). */
const seqAtual = (ref: { current: EstadoPartida | null }) => ref.current?.seq ?? 0

function urlWs(): string {
  const protocolo = location.protocol === 'https:' ? 'wss' : 'ws'
  return `${protocolo}://${location.host}/ws`
}

/**
 * Mantém a ligação ao jogo (partida local por token, ou sala online pela sessão):
 * recebe snapshots, volta a ligar sozinho se a ligação cair e calcula o
 * desfasamento entre o relógio local e o do servidor.
 */
export function usePartida(alvo: LigacaoJogo) {
  const [partida, setPartida] = useState<EstadoPartida | null>(null)
  const [sala, setSala] = useState<SalaPublica | null>(null)
  /** Modo online: o meu índice na sala/partida. */
  const [eu, setEu] = useState<number | null>(null)
  const [ligacao, setLigacao] = useState<EstadoLigacao>('a-ligar')
  const [erroFatal, setErroFatal] = useState<CodigoErroProtocolo | null>(null)
  const [ultimoErro, setUltimoErro] = useState<ErroRecebido | null>(null)
  /** servidor − local, em ms. */
  const [desfasamento, setDesfasamento] = useState(0)

  const wsRef = useRef<WebSocket | null>(null)
  const partidaRef = useRef<EstadoPartida | null>(null)

  useEffect(() => {
    let ativo = true
    let tentativas = 0
    let temporizador: ReturnType<typeof setTimeout> | undefined

    const ligar = () => {
      if (!ativo) return
      setLigacao('a-ligar')
      const ws = new WebSocket(urlWs())
      wsRef.current = ws

      ws.onopen = () => {
        tentativas = 0
        const entrar: MensagemCliente =
          alvo.modo === 'sala'
            ? { t: 'sala', codigo: alvo.codigo }
            : { t: 'entrar', partidaId: alvo.partidaId, token: alvo.token }
        ws.send(JSON.stringify(entrar))
      }

      ws.onmessage = (ev) => {
        let m: MensagemServidor
        try {
          m = JSON.parse(String(ev.data)) as MensagemServidor
        } catch {
          return
        }
        if (m.t === 'estado') {
          setDesfasamento(m.agoraServidor - Date.now())
          partidaRef.current = m.partida
          setPartida(m.partida)
          if (m.eu !== undefined) setEu(m.eu)
          setLigacao('ligado')
        } else if (m.t === 'sala') {
          setSala(m.sala)
          setEu(m.eu)
          setLigacao('ligado')
        } else if (ERROS_FATAIS.includes(m.codigo)) {
          ativo = false
          setErroFatal(m.codigo)
          ws.close()
        } else {
          setUltimoErro((anterior) => ({ codigo: m.codigo, id: (anterior?.id ?? 0) + 1 }))
        }
      }

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null
        if (!ativo) return
        setLigacao('desligado')
        const espera = ESPERAS_RECONEXAO_MS[Math.min(tentativas, ESPERAS_RECONEXAO_MS.length - 1)]
        tentativas++
        temporizador = setTimeout(ligar, espera)
      }
    }

    ligar()
    return () => {
      ativo = false
      clearTimeout(temporizador)
      wsRef.current?.close()
      wsRef.current = null
    }
  }, [alvo])

  const enviar = useCallback((m: MensagemCliente) => {
    const ws = wsRef.current
    if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m))
  }, [])

  const acoes = {
    jogarLetra: useCallback(
      (letra: string, fechar: boolean) =>
        enviar({ t: 'letra', seq: seqAtual(partidaRef), letra, fechar }),
      [enviar],
    ),
    interrogar: useCallback(() => enviar({ t: 'interrogar', seq: seqAtual(partidaRef) }), [enviar]),
    responder: useCallback(
      (palavra: string) => enviar({ t: 'responder', seq: seqAtual(partidaRef), palavra }),
      [enviar],
    ),
    continuar: useCallback(() => enviar({ t: 'continuar', seq: seqAtual(partidaRef) }), [enviar]),
  }

  return { partida, sala, eu, ligacao, erroFatal, ultimoErro, desfasamento, ...acoes }
}

/** Milissegundos que faltam até `prazo` (relógio do servidor), atualizado a ~10 fps. */
export function useRestante(prazo: number | null, desfasamento: number): number | null {
  const calcular = useCallback(
    () => (prazo === null ? null : Math.max(0, prazo - (Date.now() + desfasamento))),
    [prazo, desfasamento],
  )
  const [restante, setRestante] = useState(calcular)

  useEffect(() => {
    setRestante(calcular())
    if (prazo === null) return
    const id = setInterval(() => setRestante(calcular()), 100)
    return () => clearInterval(id)
  }, [calcular, prazo])

  return restante
}
