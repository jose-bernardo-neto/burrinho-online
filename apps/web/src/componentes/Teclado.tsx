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

  const tecla = (letra: string, rotulo: string = letra, largura = 'w-11') => {
    const invalida = validarLetra(mesa, letra, exigirAcentos) !== null
    const escolhida = previa === letra
    return (
      <button
        key={letra}
        type="button"
        disabled={desativado || invalida}
        onClick={() => aoEscolher(letra)}
        className={`h-12 ${largura} rounded-lg font-display text-lg transition-all duration-75 active:translate-y-0.5 disabled:opacity-30 ${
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
    <section className="flex flex-col items-center gap-1.5 select-none" aria-label="Teclado">
      {linhas.map((linha) => (
        <div key={linha.join('')} className="flex gap-1.5">
          {linha.map((l) => tecla(l))}
        </div>
      ))}
      <div className="flex gap-1.5">
        {tecla('-', 'HÍFEN', 'w-24')}
        {tecla(' ', 'ESPAÇO', 'w-56')}
        <button
          type="button"
          disabled={desativado || !previa}
          onClick={aoApagar}
          aria-label="Apagar"
          className="h-12 w-24 rounded-lg bg-breu-800 text-breu-300 shadow-[0_3px_0_var(--color-breu-950)] transition-all hover:text-white active:translate-y-0.5 disabled:opacity-30"
        >
          <FontAwesomeIcon icon={faDeleteLeft} />
        </button>
      </div>
    </section>
  )
}
