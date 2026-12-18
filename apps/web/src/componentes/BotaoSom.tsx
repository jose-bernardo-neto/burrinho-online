import { faVolumeHigh, faVolumeXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { definirSom, somLigado } from '../lib/sons.ts'

export function BotaoSom() {
  const [ligado, setLigado] = useState(somLigado)
  return (
    <button
      type="button"
      onClick={() => {
        definirSom(!ligado)
        setLigado(!ligado)
      }}
      aria-label={ligado ? 'Desligar som' : 'Ligar som'}
      title={ligado ? 'Desligar som' : 'Ligar som'}
      className="grid size-10 place-items-center rounded-lg text-breu-300 transition-colors hover:bg-breu-800 hover:text-tinta"
    >
      <FontAwesomeIcon icon={ligado ? faVolumeHigh : faVolumeXmark} />
    </button>
  )
}
