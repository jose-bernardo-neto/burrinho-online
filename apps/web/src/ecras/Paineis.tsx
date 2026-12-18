import { BURRINHO, type EstadoPartida, type Resultado } from '@burrinho/shared'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import {
  faBullhorn,
  faHourglassEnd,
  faHouse,
  faLock,
  faLockOpen,
  faMagnifyingGlass,
  faMask,
  faPaperPlane,
  faPlay,
  faPlus,
  faRotateRight,
  faSkull,
  faTrophy,
} from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type CSSProperties, type FormEvent, useMemo, useState } from 'react'
import { Botao } from '../componentes/Botao.tsx'
import { Cronometro } from '../componentes/Cronometro.tsx'
import { Modal } from '../componentes/Modal.tsx'
import {
  descreverPenalizacao,
  descreverResultado,
  escolherFrase,
  FRASES_ELIMINACAO,
  mostrarMesa,
  type Tema,
} from '../lib/textos.ts'

const ICONES_RESULTADO: Record<Resultado['tipo'], IconDefinition> = {
  FECHO_VALIDO: faLock,
  FECHO_INVALIDO: faLockOpen,
  TEMPO_JOGADA: faHourglassEnd,
  INTERROGACAO_VALIDA: faMagnifyingGlass,
  INTERROGACAO_INVALIDA: faMask,
}

// ── Interrogação ─────────────────────────────────────────────────────────────

interface PropsInterrogacao {
  partida: EstadoPartida
  restante: number | null
  aoResponder: (palavra: string) => void
  /** Modo online: só o interrogado escreve; os outros esperam. */
  podeResponder?: boolean
}

export function PainelInterrogacao({
  partida,
  restante,
  aoResponder,
  podeResponder = true,
}: PropsInterrogacao) {
  const [palavra, setPalavra] = useState('')
  const { interrogacao, jogadores, mesa, config } = partida
  if (!interrogacao) return null
  const interrogador = jogadores[interrogacao.interrogador]?.iniciais
  const interrogado = jogadores[interrogacao.interrogado]?.iniciais

  const enviar = (e: FormEvent) => {
    e.preventDefault()
    if (palavra.trim()) aoResponder(palavra)
  }

  return (
    <Modal rotulo="Interrogação" largura="max-w-xl">
      <div className="flex flex-col items-center gap-5 text-center">
        <span className="grid size-16 animate-urgente place-items-center rounded-full bg-rubi-500 text-3xl text-sobre-primaria shadow-[0_0_30px_color-mix(in_srgb,var(--color-rubi-500)_60%,transparent)]">
          <FontAwesomeIcon icon={faBullhorn} />
        </span>
        <h2 className="font-display text-3xl text-tinta uppercase">
          <span className="text-rubi-400">{interrogador}</span> interroga{' '}
          <span className="text-rubi-400">{interrogado}</span>!
        </h2>
        <p className="text-breu-300">
          <strong className="text-tinta">{interrogado}</strong>, escreve a palavra completa que
          tinhas em mente para{' '}
          <strong className="font-display tracking-wider text-ouro-300">
            “{mostrarMesa(mesa)}”
          </strong>
          .
        </p>
        <Cronometro restante={restante} totalSeg={config.tempoInterrogacaoSeg} />
        {!podeResponder && (
          <p className="animate-pulse font-display text-breu-300 uppercase">
            À espera da resposta de {interrogado}…
          </p>
        )}
        <form onSubmit={enviar} className={`flex w-full gap-2 ${podeResponder ? '' : 'hidden'}`}>
          <input
            // biome-ignore lint/a11y/noAutofocus: o interrogado tem de responder já
            autoFocus
            value={palavra}
            onChange={(e) => setPalavra(e.target.value)}
            maxLength={100}
            placeholder="A palavra completa…"
            aria-label="Palavra completa"
            className="h-14 min-w-0 flex-1 rounded-xl border-2 border-breu-600 bg-breu-950 px-4 font-display text-xl tracking-wide uppercase placeholder:font-corpo placeholder:text-base placeholder:tracking-normal placeholder:normal-case focus:border-rubi-500 focus:outline-none"
          />
          <Botao
            type="submit"
            icone={faPaperPlane}
            tamanho="md"
            className="h-14"
            disabled={!palavra.trim()}
          >
            Responder
          </Botao>
        </form>
      </div>
    </Modal>
  )
}

/** Provocação grande para quem completou BURRINHO. */
function FraseEliminacao({ semente }: { semente: number }) {
  return (
    <p className="animate-carimbo font-display text-2xl text-rubi-400 uppercase [animation-delay:350ms]">
      {escolherFrase(FRASES_ELIMINACAO, semente)}
    </p>
  )
}

// ── Resultado ────────────────────────────────────────────────────────────────

interface PropsResultado {
  partida: EstadoPartida
  tema: Tema
  aoContinuar: () => void
}

export function PainelResultado({ partida, tema, aoContinuar }: PropsResultado) {
  const { resultado, jogadores, proximoAComecar } = partida
  if (!resultado) return null
  const desc = descreverResultado(resultado, jogadores, tema, partida.seq)
  const pen = resultado.penalizacao

  return (
    <Modal rotulo={desc.titulo}>
      <div
        className={`flex flex-col items-center gap-5 text-center ${desc.tom === 'mau' ? 'animate-tremer' : ''}`}
      >
        <span
          className={`grid size-14 place-items-center rounded-full text-2xl ${
            desc.tom === 'bom' ? 'bg-ouro-400 text-breu-950' : 'bg-rubi-500 text-sobre-primaria'
          }`}
        >
          <FontAwesomeIcon icon={ICONES_RESULTADO[resultado.tipo]} />
        </span>
        <h2
          className={`font-display text-3xl uppercase ${desc.tom === 'bom' ? 'text-ouro-300' : 'texto-brilho text-tinta'}`}
        >
          {desc.titulo}
        </h2>
        <p className="text-breu-100 text-lg">{desc.detalhe}</p>

        {pen && (
          <div className="flex flex-col items-center gap-3">
            <span className="peca size-24 animate-carimbo text-6xl">{pen.letra}</span>
            <p
              className={`flex items-center gap-2 font-display uppercase ${pen.eliminado ? 'text-rubi-400' : 'text-breu-100'}`}
            >
              {pen.eliminado && <FontAwesomeIcon icon={faSkull} />}
              {descreverPenalizacao(pen, jogadores)}
            </p>
            {pen.eliminado && <FraseEliminacao semente={partida.seq} />}
          </div>
        )}

        {proximoAComecar !== null && (
          <p className="text-breu-300">
            Próxima palavra:{' '}
            <strong className="font-display text-tinta">
              {jogadores[proximoAComecar]?.iniciais}
            </strong>{' '}
            começa.
          </p>
        )}
        <Botao icone={faPlay} atalho="Enter" onClick={aoContinuar}>
          Continuar
        </Botao>
      </div>
    </Modal>
  )
}

// ── Fim ──────────────────────────────────────────────────────────────────────

// Cores do tema ativo (variáveis CSS), para os confetes acompanharem o tema.
const CORES_CONFETE = [
  'var(--color-rubi-500)',
  'var(--color-rubi-400)',
  'var(--color-ouro-400)',
  'var(--color-breu-100)',
]

function Confete() {
  const pecas = useMemo(
    () =>
      Array.from({ length: 70 }, (_, i) => ({
        id: i,
        esquerda: Math.random() * 100,
        atraso: Math.random() * 1.5,
        duracao: 2.5 + Math.random() * 2.5,
        deriva: `${(Math.random() - 0.5) * 30}vw`,
        cor: CORES_CONFETE[i % CORES_CONFETE.length],
        tamanho: 6 + Math.random() * 8,
      })),
    [],
  )
  return (
    <div className="pointer-events-none fixed inset-0 z-[55] overflow-hidden" aria-hidden>
      {pecas.map((p) => (
        <span
          key={p.id}
          className="absolute top-0 animate-confete rounded-[2px]"
          style={
            {
              left: `${p.esquerda}%`,
              width: p.tamanho,
              height: p.tamanho * 0.5,
              background: p.cor,
              animationDelay: `${p.atraso}s`,
              animationDuration: `${p.duracao}s`,
              '--deriva': p.deriva,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}

interface PropsFim {
  partida: EstadoPartida
  tema: Tema
  /** `null` esconde o botão (no modo online a revanche é uma sala nova). */
  aoRevanche: (() => void) | null
  aoNovaPartida: () => void
  aoInicio: () => void
  aCriarRevanche: boolean
}

export function PainelFim({
  partida,
  tema,
  aoRevanche,
  aoNovaPartida,
  aoInicio,
  aCriarRevanche,
}: PropsFim) {
  const { jogadores, vencedor, resultado } = partida
  const classificacao = jogadores
    .map((j, i) => ({ ...j, i }))
    .sort((a, b) => a.penalizacoes - b.penalizacoes)

  return (
    <>
      <Confete />
      <Modal rotulo="Fim da partida" largura="max-w-xl">
        <div className="flex flex-col items-center gap-5 text-center">
          <FontAwesomeIcon
            icon={faTrophy}
            className="animate-flutuar text-6xl text-ouro-400 drop-shadow-[0_0_20px_color-mix(in_srgb,var(--color-ouro-400)_50%,transparent)]"
          />
          <h2 className="texto-brilho font-display text-5xl text-tinta uppercase">
            {vencedor !== null ? `${jogadores[vencedor]?.iniciais} venceu!` : 'Fim!'}
          </h2>
          {resultado && (
            <p className="text-breu-300">
              {descreverResultado(resultado, jogadores, tema, partida.seq).detalhe}{' '}
              {resultado.penalizacao && descreverPenalizacao(resultado.penalizacao, jogadores)}
            </p>
          )}
          {resultado?.penalizacao?.eliminado && <FraseEliminacao semente={partida.seq} />}

          <ol className="flex w-full flex-col gap-2">
            {classificacao.map((j, posicao) => (
              <li
                key={j.iniciais}
                className={`flex animate-subir items-center gap-4 rounded-xl px-4 py-2 ${
                  j.i === vencedor ? 'border border-ouro-400/60 bg-breu-800' : 'bg-breu-800/50'
                }`}
                style={{ animationDelay: `${300 + posicao * 120}ms` }}
              >
                <span className="w-8 font-display text-ouro-400">{posicao + 1}º</span>
                <span className="flex-1 text-left font-display text-xl">{j.iniciais}</span>
                <span className="font-display text-rubi-400 tracking-widest">
                  {BURRINHO.slice(0, j.penalizacoes) || '—'}
                </span>
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap justify-center gap-3">
            {aoRevanche && (
              <Botao icone={faRotateRight} onClick={aoRevanche} disabled={aCriarRevanche} semSom>
                {aCriarRevanche ? 'A preparar…' : 'Revanche'}
              </Botao>
            )}
            <Botao variante="secundario" icone={faPlus} onClick={aoNovaPartida}>
              Nova partida
            </Botao>
            <Botao variante="fantasma" icone={faHouse} onClick={aoInicio}>
              Início
            </Botao>
          </div>
        </div>
      </Modal>
    </>
  )
}
