import { BURRINHO, type EstadoPartida, MAX_PENALIZACOES } from '@burrinho/shared'
import { faCaretDown, faSkull } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

interface Props {
  partida: EstadoPartida
  /** Modo online: índice de quem está neste dispositivo. */
  eu?: number | null
}

/** Uma ficha por jogador, com as letras de BURRINHO recebidas. */
export function Placar({ partida, eu = null }: Props) {
  const destaque =
    partida.fase === 'JOGADA'
      ? partida.vez
      : partida.fase === 'INTERROGACAO'
        ? (partida.interrogacao?.interrogado ?? null)
        : null

  // No telemóvel desliza na horizontal; as margens automáticas centram quando cabe.
  return (
    <ul className="-mx-3 flex max-w-[calc(100%+1.5rem)] snap-x gap-2 overflow-x-auto px-3 pt-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:max-w-none sm:flex-wrap sm:justify-center sm:gap-3 sm:overflow-visible sm:p-0">
      {partida.jogadores.map((jogador, i) => {
        const eliminado = jogador.penalizacoes >= MAX_PENALIZACOES
        const ativo = destaque === i
        const vencedor = partida.vencedor === i
        return (
          <li
            key={jogador.iniciais}
            className={`relative flex min-w-28 shrink-0 snap-center flex-col items-center gap-2 rounded-xl border px-2.5 pt-3 pb-3 transition-all duration-300 first:ml-auto last:mr-auto sm:min-w-36 sm:px-4 sm:first:ml-0 sm:last:mr-0 ${
              ativo
                ? 'animate-pulsar -translate-y-1 border-rubi-500 bg-rubi-900/40'
                : vencedor
                  ? 'border-ouro-400/70 bg-breu-800'
                  : 'border-breu-700 bg-breu-900/80'
            } ${eliminado ? 'opacity-45 grayscale' : ''}`}
          >
            {ativo && (
              <span className="absolute -top-5 left-1/2 -translate-x-1/2 animate-flutuar text-ouro-400">
                <FontAwesomeIcon icon={faCaretDown} />
              </span>
            )}
            <span className="flex items-center gap-2 font-display text-2xl">
              {eliminado && <FontAwesomeIcon icon={faSkull} className="text-base text-breu-300" />}
              <span className={eliminado ? 'line-through decoration-rubi-500' : ''}>
                {jogador.iniciais}
              </span>
              {eu === i && (
                <span className="rounded bg-ouro-400 px-1.5 py-0.5 font-display text-[10px] text-breu-950 uppercase">
                  Tu
                </span>
              )}
            </span>
            <span
              className="flex gap-0.5"
              role="img"
              aria-label={`${jogador.penalizacoes} de 8 letras`}
            >
              {BURRINHO.split('').map((letra, j) => {
                const recebida = j < jogador.penalizacoes
                return (
                  <span
                    // biome-ignore lint/suspicious/noArrayIndexKey: posições fixas de BURRINHO
                    key={j}
                    className={`grid size-4 place-items-center rounded-[3px] font-display text-[0.55rem] sm:size-[1.15rem] sm:text-[0.6rem] ${
                      recebida
                        ? 'animate-pop bg-rubi-500 text-sobre-primaria shadow-[0_0_8px_color-mix(in_srgb,var(--color-rubi-500)_60%,transparent)]'
                        : 'border border-breu-600 text-breu-500'
                    }`}
                  >
                    {letra}
                  </span>
                )
              })}
            </span>
          </li>
        )
      })}
    </ul>
  )
}
