import burro from '../assets/burro.png'

interface Props {
  tamanho?: 'grande' | 'pequeno'
  /** Esconde o nome em ecrãs estreitos (cabeçalhos apertados). */
  soSilhuetaNoTelemovel?: boolean
  /** Por cima da imagem azul do início: no Oceano fica branco, com sombra. */
  sobreImagem?: boolean
}

/**
 * Logótipo: silhueta do burro (máscara CSS, por isso toma a cor do tema) e o
 * nome em letra manuscrita.
 */
export function Logo({
  tamanho = 'grande',
  soSilhuetaNoTelemovel = false,
  sobreImagem = false,
}: Props) {
  const grande = tamanho === 'grande'
  return (
    <h1
      className={`flex items-center ${grande ? 'gap-3 sm:gap-5' : 'gap-2'} ${sobreImagem ? 'logo-sobre-imagem' : ''}`}
      aria-label="Burrinho"
    >
      {/* A sombra fica no invólucro: na própria máscara seria recortada. */}
      <span aria-hidden className="logo-burro-sombra">
        <span
          className={`logo-burro ${grande ? 'h-24 sm:h-40' : 'h-9 sm:h-10'}`}
          style={{ maskImage: `url(${burro})`, WebkitMaskImage: `url(${burro})` }}
        />
      </span>
      <span
        aria-hidden
        className={`flex-col items-start ${soSilhuetaNoTelemovel ? 'hidden sm:flex' : 'flex'}`}
      >
        <span
          className={`logo-nome font-marca ${grande ? 'text-7xl sm:text-9xl' : 'text-3xl sm:text-4xl'}`}
        >
          Burrinho
        </span>
        {grande && (
          <span className="logo-online mt-1 ml-2 font-corpo font-bold text-rubi-500 text-sm tracking-[0.45em] uppercase sm:text-base">
            Online
          </span>
        )}
      </span>
    </h1>
  )
}
