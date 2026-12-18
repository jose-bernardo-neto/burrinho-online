interface Props {
  mesa: string
  /** Letra escolhida mas ainda não confirmada. */
  previa?: string | null
  tremer?: boolean
}

function Peca({ letra }: { letra: string }) {
  if (letra === ' ') {
    return (
      <span className="w-4 sm:w-8">
        <span className="sr-only">espaço</span>
      </span>
    )
  }
  return <span className="peca size-11 animate-pop text-2xl sm:size-16 sm:text-4xl">{letra}</span>
}

/** A palavra em construção, em peças grandes. */
export function Mesa({ mesa, previa, tremer }: Props) {
  const vazia = mesa === '' && !previa

  return (
    <section
      className={`flex min-h-24 flex-wrap items-center justify-center gap-2 sm:gap-3 ${tremer ? 'animate-tremer' : ''}`}
      aria-live="polite"
      aria-label={`Mesa: ${mesa || 'vazia'}`}
    >
      {vazia ? (
        <p className="text-balance text-center font-display text-breu-400 uppercase sm:text-lg">
          Mesa vazia <span className="text-ouro-400">·</span> começa a palavra!
        </p>
      ) : (
        <>
          {mesa.split('').map((letra, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a mesa só cresce no fim
            <Peca key={i} letra={letra} />
          ))}
          {previa !== undefined && (
            <span
              className={`grid size-11 place-items-center rounded-[0.6rem] border-2 border-dashed font-display text-2xl sm:size-16 sm:text-4xl ${
                previa ? 'border-ouro-400 text-ouro-300' : 'border-breu-500 text-breu-500'
              }`}
            >
              {previa === ' ' ? '␣' : previa || <span className="animate-piscar">_</span>}
            </span>
          )}
        </>
      )}
    </section>
  )
}
