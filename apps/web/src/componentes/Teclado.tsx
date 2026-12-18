import { validarLetra } from '@burrinho/shared'
import { faDeleteLeft } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'

interface Props {
  mesa: string
  exigirAcentos: boolean
  previa: string | null
  desativado?: boolean
  aoEscolher: (letra: string) => void
  aoApagar: () => void
}

const LINHAS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']

/** Teclado virtual da mesa: A–Z, Ç (se a sala exigir acentos), espaço e hífen. */
export function Teclado({ mesa, exigirAcentos, previa, desativado, aoEscolher, aoApagar }: Props) {
  const linhas = LINHAS.map((l) => l.split(''))
  if (exigirAcentos) linhas[1]?.push('Ç')

  // No telemóvel as teclas dividem a largura (flex-1); a partir de sm têm largura fixa.
  const tecla = (
    letra: string,
    rotulo: string = letra,
    largura = 'flex-1 max-w-11 sm:w-11 sm:flex-none',
  ) => {
    const invalida = validarLetra(mesa, letra, exigirAcentos) !== null
    const escolhida = previa === letra
    return (
      <button
        key={letra}
        type="button"
        disabled={desativado || invalida}
        onClick={() => aoEscolher(letra)}
        className={`h-12 min-w-0 ${largura} rounded-lg font-display text-base sm:text-lg transition-all duration-75 active:translate-y-0.5 disabled:opacity-30 ${
          escolhida
            ? 'bg-ouro-400 text-breu-950 shadow-[0_3px_0_var(--color-ouro-500)]'
            : 'bg-breu-800 text-breu-100 shadow-[0_3px_0_var(--color-breu-950)] hover:bg-rubi-600 hover:text-white'
        }`}
      >
        {rotulo}
      </button>
    )
  }

  return (
    <section
      className="flex w-full max-w-xl flex-col items-center gap-1.5 select-none"
      aria-label="Teclado"
    >
      {linhas.map((linha) => (
        <div key={linha.join('')} className="flex w-full justify-center gap-1 sm:gap-1.5">
          {linha.map((l) => tecla(l))}
        </div>
      ))}
      <div className="flex w-full justify-center gap-1 sm:gap-1.5">
        {tecla('-', 'HÍFEN', 'flex-[2] text-sm sm:w-24 sm:flex-none')}
        {tecla(' ', 'ESPAÇO', 'flex-[5] text-sm sm:w-56 sm:flex-none')}
        <button
          type="button"
          disabled={desativado || !previa}
          onClick={aoApagar}
          aria-label="Apagar"
          className="h-12 flex-[2] rounded-lg bg-breu-800 sm:w-24 sm:flex-none text-breu-300 shadow-[0_3px_0_var(--color-breu-950)] transition-all hover:text-tinta active:translate-y-0.5 disabled:opacity-30"
        >
          <FontAwesomeIcon icon={faDeleteLeft} />
        </button>
      </div>
    </section>
  )
}
