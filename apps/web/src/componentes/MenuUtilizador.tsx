import { faChevronDown, faDoorOpen, faUser } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Presenca, useASair } from './Presenca.tsx'

interface Props {
  nome: string
  aoVerSalas: () => void
  className?: string
}

/**
 * Nome do utilizador na barra de cima; ao tocar abre um menu com "As minhas salas".
 * Desenhado num portal (como o seletor de tema) para ficar por cima de tudo.
 */
export function MenuUtilizador({ nome, aoVerSalas, className = '' }: Props) {
  const [aberto, setAberto] = useState(false)
  const [posicao, setPosicao] = useState({ top: 0, left: 0 })
  const botao = useRef<HTMLButtonElement>(null)

  const abrir = () => {
    const r = botao.current?.getBoundingClientRect()
    if (r) setPosicao({ top: r.bottom + 8, left: r.left })
    setAberto(true)
  }

  useEffect(() => {
    if (!aberto) return
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false)
    const fechar = () => setAberto(false)
    document.addEventListener('keydown', tecla)
    window.addEventListener('resize', fechar)
    return () => {
      document.removeEventListener('keydown', tecla)
      window.removeEventListener('resize', fechar)
    }
  }, [aberto])

  return (
    <>
      <button
        ref={botao}
        type="button"
        onClick={() => (aberto ? setAberto(false) : abrir())}
        aria-haspopup="menu"
        aria-expanded={aberto}
        aria-label={`Menu de ${nome}`}
        className={`flex min-w-0 items-center gap-2 rounded-full border border-breu-700 px-3 py-1.5 text-breu-100 text-sm transition-colors hover:bg-breu-800 ${className}`}
      >
        <FontAwesomeIcon icon={faUser} className="text-ouro-400" />
        <span className="truncate" data-testid="utilizador">
          {nome}
        </span>
        <FontAwesomeIcon
          icon={faChevronDown}
          className={`text-breu-400 text-xs transition-transform ${aberto ? 'rotate-180' : ''}`}
        />
      </button>

      {createPortal(
        <Presenca visivel={aberto} duracaoMs={240}>
          <Menu
            posicao={posicao}
            aoFechar={() => setAberto(false)}
            aoVerSalas={() => {
              setAberto(false)
              aoVerSalas()
            }}
          />
        </Presenca>,
        document.body,
      )}
    </>
  )
}

function Menu({
  posicao,
  aoFechar,
  aoVerSalas,
}: {
  posicao: { top: number; left: number }
  aoFechar: () => void
  aoVerSalas: () => void
}) {
  const aSair = useASair()
  return (
    <div className="fixed inset-0 z-[60]" inert={aSair || undefined}>
      <button
        type="button"
        aria-label="Fechar o menu"
        onClick={aoFechar}
        className={`absolute inset-0 cursor-default bg-breu-950/45 backdrop-blur-sm sm:bg-transparent sm:backdrop-blur-none ${
          aSair ? 'animate-esvanecer' : 'animate-desvanecer'
        }`}
      />
      <div
        role="menu"
        style={{ '--topo': `${posicao.top}px`, '--esquerda': `${posicao.left}px` } as CSSProperties}
        className={`absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col gap-1 rounded-3xl border border-breu-700 bg-breu-900/95 p-3 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:top-(--topo) sm:bottom-auto sm:left-(--esquerda) sm:w-60 sm:rounded-2xl sm:p-2 ${
          aSair ? 'animate-sair' : 'animate-entrar'
        }`}
      >
        <button
          type="button"
          role="menuitem"
          onClick={aoVerSalas}
          className="flex items-center gap-3 rounded-2xl px-3 py-3 text-left text-tinta transition-colors hover:bg-breu-800 sm:rounded-xl sm:py-2"
        >
          <FontAwesomeIcon icon={faDoorOpen} className="w-5 text-rubi-500" />
          <span className="flex flex-col">
            <span className="font-semibold">As minhas salas</span>
            <span className="text-breu-400 text-xs">Entrar ou encerrar salas abertas</span>
          </span>
        </button>
      </div>
    </div>
  )
}
