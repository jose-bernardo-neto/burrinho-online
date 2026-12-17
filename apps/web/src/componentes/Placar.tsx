import { BURRINHO, type EstadoPartida, MAX_PENALIZACOES } from '@burrinho/shared'
import { faCaretDown, faSkull } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

interface Props {
  partida: EstadoPartida
}

/** Uma ficha por jogador, com as letras de BURRINHO recebidas. */
export function Placar({ partida }: Props) {
  const destaque =
    partida.fase === 'JOGADA'
      ? partida.vez
      : partida.fase === 'INTERROGACAO'
        ? (partida.interrogacao?.interrogado ?? null)
        : null

  return (
    <ul className="flex flex-wrap justify-center gap-3">
      {partida.jogadores.map((jogador, i) => {
        const eliminado = jogador.penalizacoes >= MAX_PENALIZACOES
        const ativo = destaque === i
        const vencedor = partida.vencedor === i
        return (
          <li
            key={jogador.iniciais}
            className={`relative flex min-w-36 flex-col items-center gap-2 rounded-xl border px-4 pt-3 pb-3 transition-all duration-300 ${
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
                    className={`grid size-[1.15rem] place-items-center rounded-[3px] font-display text-[0.6rem] ${
                      recebida
                        ? 'animate-pop bg-rubi-500 text-white shadow-[0_0_8px_rgb(229_25_43/0.6)]'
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
