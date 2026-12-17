/**
 * Efeitos sonoros de arcada sintetizados com Web Audio (sem ficheiros).
 * O AudioContext só é criado no primeiro som, depois de um gesto do utilizador.
 */

import { gravarSomLigado, lerSomLigado } from './armazenamento.ts'

export type Som =
  | 'tecla'
  | 'letra'
  | 'sucesso'
  | 'penalizacao'
  | 'eliminado'
  | 'interrogar'
  | 'tique'
  | 'erro'
  | 'vitoria'
  | 'iniciar'
  | 'clique'

type Onda = OscillatorType

interface Nota {
  freq: number
  /** Frequência final (glissando). */
  ate?: number
  inicio: number
  duracao: number
  onda?: Onda
  volume?: number
}

let contexto: AudioContext | null = null
let mestre: GainNode | null = null
let ligado = lerSomLigado()

function obterContexto(): { ctx: AudioContext; saida: GainNode } | null {
  if (typeof window === 'undefined' || !('AudioContext' in window)) return null
  if (!contexto) {
    contexto = new AudioContext()
    mestre = contexto.createGain()
    mestre.gain.value = 0.22
    mestre.connect(contexto.destination)
  }
  if (contexto.state === 'suspended') void contexto.resume()
  return mestre ? { ctx: contexto, saida: mestre } : null
}

function tocarNotas(notas: Nota[]): void {
  const audio = obterContexto()
  if (!audio) return
  const { ctx, saida } = audio
  const t0 = ctx.currentTime + 0.005

  for (const n of notas) {
    const osc = ctx.createOscillator()
    const env = ctx.createGain()
    const inicio = t0 + n.inicio
    const fim = inicio + n.duracao
    const volume = n.volume ?? 0.6

    osc.type = n.onda ?? 'square'
    osc.frequency.setValueAtTime(n.freq, inicio)
    if (n.ate) osc.frequency.exponentialRampToValueAtTime(n.ate, fim)

    env.gain.setValueAtTime(0.0001, inicio)
    env.gain.exponentialRampToValueAtTime(volume, inicio + 0.008)
    env.gain.exponentialRampToValueAtTime(0.0001, fim)

    osc.connect(env).connect(saida)
    osc.start(inicio)
    osc.stop(fim + 0.02)
  }
}

function ruido(inicio: number, duracao: number, volume = 0.35): void {
  const audio = obterContexto()
  if (!audio) return
  const { ctx, saida } = audio
  const amostras = Math.floor(ctx.sampleRate * duracao)
  const buffer = ctx.createBuffer(1, amostras, ctx.sampleRate)
  const dados = buffer.getChannelData(0)
  for (let i = 0; i < amostras; i++) dados[i] = (Math.random() * 2 - 1) * (1 - i / amostras)

  const fonte = ctx.createBufferSource()
  const env = ctx.createGain()
  fonte.buffer = buffer
  env.gain.value = volume
  fonte.connect(env).connect(saida)
  fonte.start(ctx.currentTime + inicio)
}

/** Sequência de notas igualmente espaçadas (arpejo). */
const arpejo = (freqs: number[], passo: number, duracao: number, onda: Onda = 'square'): Nota[] =>
  freqs.map((freq, i) => ({ freq, inicio: i * passo, duracao, onda }))

const SONS: Record<Som, () => void> = {
  clique: () => tocarNotas([{ freq: 660, inicio: 0, duracao: 0.04, onda: 'square', volume: 0.3 }]),
  tecla: () => tocarNotas([{ freq: 1046, inicio: 0, duracao: 0.03, onda: 'square', volume: 0.25 }]),
  letra: () =>
    tocarNotas([
      { freq: 523, inicio: 0, duracao: 0.06 },
      { freq: 784, inicio: 0.05, duracao: 0.09 },
    ]),
  sucesso: () => tocarNotas(arpejo([523, 659, 784, 1046, 1318], 0.07, 0.14)),
  penalizacao: () =>
    tocarNotas([
      { freq: 440, ate: 110, inicio: 0, duracao: 0.45, onda: 'sawtooth', volume: 0.5 },
      { freq: 220, ate: 55, inicio: 0.08, duracao: 0.45, onda: 'square', volume: 0.35 },
    ]),
  eliminado: () => {
    tocarNotas([
      ...arpejo([392, 330, 262, 196], 0.16, 0.22, 'sawtooth'),
      { freq: 98, ate: 40, inicio: 0.64, duracao: 0.7, onda: 'square', volume: 0.5 },
    ])
    ruido(0.62, 0.5, 0.25)
  },
  interrogar: () =>
    tocarNotas(
      [0, 1, 2, 3].map((i) => ({
        freq: i % 2 ? 660 : 880,
        inicio: i * 0.13,
        duracao: 0.12,
        onda: 'square' as const,
        volume: 0.45,
      })),
    ),
  tique: () =>
    tocarNotas([{ freq: 1500, inicio: 0, duracao: 0.025, onda: 'triangle', volume: 0.5 }]),
  erro: () =>
    tocarNotas([
      { freq: 140, inicio: 0, duracao: 0.09, onda: 'square', volume: 0.45 },
      { freq: 110, inicio: 0.1, duracao: 0.14, onda: 'square', volume: 0.45 },
    ]),
  vitoria: () =>
    tocarNotas([
      ...arpejo([523, 523, 523, 659], 0.12, 0.11),
      { freq: 784, inicio: 0.5, duracao: 0.2 },
      { freq: 659, inicio: 0.72, duracao: 0.12 },
      { freq: 784, inicio: 0.86, duracao: 0.5 },
      { freq: 1046, inicio: 0.86, duracao: 0.5, onda: 'triangle', volume: 0.4 },
    ]),
  iniciar: () =>
    tocarNotas([
      { freq: 220, ate: 880, inicio: 0, duracao: 0.25, onda: 'square', volume: 0.4 },
      ...arpejo([880, 1175, 1760], 0.06, 0.1).map((n) => ({ ...n, inicio: n.inicio + 0.24 })),
    ]),
}

export function tocar(som: Som): void {
  if (!ligado) return
  try {
    SONS[som]()
  } catch {
    // Áudio indisponível: o jogo continua em silêncio.
  }
}

export function somLigado(): boolean {
  return ligado
}

export function definirSom(valor: boolean): void {
  ligado = valor
  gravarSomLigado(valor)
  if (valor) tocar('clique')
}
