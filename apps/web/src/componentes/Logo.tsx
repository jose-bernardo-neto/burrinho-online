import { BURRINHO } from '@burrinho/shared'

interface Props {
  tamanho?: 'grande' | 'pequeno'
}

/** BURRINHO em peças que flutuam em onda. */
export function Logo({ tamanho = 'grande' }: Props) {
  const grande = tamanho === 'grande'
  return (
    <h1 className={`flex ${grande ? 'gap-2 sm:gap-3' : 'gap-1'}`} aria-label="Burrinho">
      {BURRINHO.split('').map((letra, i) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: letras fixas de uma palavra constante
          key={i}
          aria-hidden
          className={`peca ${grande ? 'size-14 text-3xl sm:size-20 sm:text-5xl' : 'size-8 rounded-md text-base'} ${grande ? 'animate-flutuar' : ''}`}
          style={grande ? { animationDelay: `${i * 120}ms` } : undefined}
        >
          {letra}
        </span>
      ))}
    </h1>
  )
}
