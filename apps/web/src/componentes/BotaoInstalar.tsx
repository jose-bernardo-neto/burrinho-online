import { faArrowUpFromBracket, faDownload, faXmark } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useState } from 'react'
import { useInstalar } from '../lib/pwa.ts'
import { Botao } from './Botao.tsx'
import { Presenca, useASair } from './Presenca.tsx'

/** "Instalar app": diálogo nativo onde existe; no iPhone/iPad, explica como fazer. */
export function BotaoInstalar() {
  const { modo, instalar } = useInstalar()
  const [ajudaIos, setAjudaIos] = useState(false)
  if (modo === 'nenhum') return null

  return (
    <div className="relative">
      <Botao
        variante="fantasma"
        tamanho="sm"
        icone={faDownload}
        onClick={() => (modo === 'prompt' ? instalar() : setAjudaIos(!ajudaIos))}
      >
        Instalar app
      </Botao>
      <Presenca visivel={ajudaIos} duracaoMs={220}>
        <AjudaIos aoFechar={() => setAjudaIos(false)} />
      </Presenca>
    </div>
  )
}

function AjudaIos({ aoFechar }: { aoFechar: () => void }) {
  const aSair = useASair()
  return (
    <div
      role="dialog"
      aria-label="Instalar no iPhone"
      className={`vidro absolute bottom-full left-1/2 z-50 mb-3 w-72 -translate-x-1/2 rounded-2xl p-4 text-left text-sm shadow-2xl ${
        aSair ? 'animate-sair' : 'animate-entrar'
      }`}
    >
      <button
        type="button"
        onClick={aoFechar}
        aria-label="Fechar"
        className="absolute top-2 right-2 grid size-7 place-items-center rounded-md text-breu-400 hover:text-tinta"
      >
        <FontAwesomeIcon icon={faXmark} />
      </button>
      <p className="mb-2 font-semibold text-tinta">Instalar no iPhone ou iPad</p>
      <ol className="flex list-decimal flex-col gap-1 pl-5 text-breu-300">
        <li>
          Toca em Partilhar{' '}
          <FontAwesomeIcon icon={faArrowUpFromBracket} className="text-ouro-400" /> no Safari.
        </li>
        <li>Escolhe «Adicionar ao ecrã principal».</li>
        <li>Abre o Burrinho a partir do ícone.</li>
      </ol>
    </div>
  )
}
