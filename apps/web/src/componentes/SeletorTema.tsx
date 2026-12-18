import { faCheck, faPalette } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { type IdTema, TEMAS, useTemaVisual } from '../lib/temaVisual.ts'
import { Presenca, useASair } from './Presenca.tsx'

interface Posicao {
  top: number
  right: number
}

/**
 * Botão com paleta que abre a escolha do tema visual (guardada neste dispositivo).
 * O menu é desenhado num portal no <body>, para não ficar por baixo de outros
 * elementos animados nem perder o desfoque: no telemóvel sobe do fundo do ecrã;
 * a partir de `sm` aparece por baixo do botão.
 */
export function SeletorTema() {
  const [tema, escolher] = useTemaVisual()
  const [aberto, setAberto] = useState(false)
  const [posicao, setPosicao] = useState<Posicao>({ top: 0, right: 0 })
  const botao = useRef<HTMLButtonElement>(null)

  const abrir = () => {
    const r = botao.current?.getBoundingClientRect()
    if (r) setPosicao({ top: r.bottom + 8, right: window.innerWidth - r.right })
    setAberto(true)
  }

  useEffect(() => {
    if (!aberto) return
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAberto(false)
    }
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
        aria-label="Escolher tema"
        aria-expanded={aberto}
        title="Escolher tema"
        className="grid size-10 place-items-center rounded-lg text-breu-300 transition-colors hover:bg-breu-800 hover:text-tinta"
      >
        <FontAwesomeIcon icon={faPalette} />
      </button>

      {createPortal(
        <Presenca visivel={aberto} duracaoMs={240}>
          <MenuTemas
            tema={tema}
            posicao={posicao}
            aoFechar={() => setAberto(false)}
            aoEscolher={(id) => {
              escolher(id)
              setAberto(false)
            }}
          />
        </Presenca>,
        document.body,
      )}
    </>
  )
}

function MenuTemas({
  tema,
  posicao,
  aoFechar,
  aoEscolher,
}: {
  tema: IdTema
  posicao: Posicao
  aoFechar: () => void
  aoEscolher: (id: IdTema) => void
}) {
  const aSair = useASair()
  return (
    <div className="fixed inset-0 z-[60]" inert={aSair || undefined}>
      {/* Fundo: no telemóvel escurece e desfoca; no computador é invisível. Tocar fecha. */}
      <button
        type="button"
        aria-label="Fechar a escolha de tema"
        onClick={aoFechar}
        className={`absolute inset-0 cursor-default bg-breu-950/45 backdrop-blur-sm sm:bg-transparent sm:backdrop-blur-none ${
          aSair ? 'animate-esvanecer' : 'animate-desvanecer'
        }`}
      />
      <fieldset
        style={{ '--topo': `${posicao.top}px`, '--direita': `${posicao.right}px` } as CSSProperties}
        className={`menu-temas absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex flex-col gap-1 rounded-3xl border border-breu-700 bg-breu-900/95 p-3 shadow-2xl backdrop-blur-xl sm:inset-x-auto sm:top-(--topo) sm:right-(--direita) sm:bottom-auto sm:w-64 sm:rounded-2xl sm:p-2 ${
          aSair ? 'animate-sair' : 'animate-entrar'
        }`}
      >
        <legend className="float-left mb-1 w-full px-2 pt-1 font-display text-breu-400 text-xs uppercase sm:sr-only">
          Tema
        </legend>
        {TEMAS.map((t) => {
          const ativo = t.id === tema
          return (
            <label
              key={t.id}
              className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-3 transition-colors has-focus-visible:outline-2 has-focus-visible:outline-ouro-400 sm:rounded-xl sm:py-2 ${ativo ? 'bg-breu-800' : 'hover:bg-breu-800/70'}`}
            >
              <input
                type="radio"
                name="tema-visual"
                value={t.id}
                checked={ativo}
                onChange={() => aoEscolher(t.id)}
                className="sr-only"
              />
              <span className="flex shrink-0 overflow-hidden rounded-md border border-breu-600">
                {t.cores.map((cor) => (
                  <span key={cor} className="size-6 sm:size-5" style={{ background: cor }} />
                ))}
              </span>
              <span className="flex flex-1 flex-col">
                <span className="font-semibold text-tinta">{t.nome}</span>
                <span className="text-breu-400 text-xs">{t.descricao}</span>
              </span>
              {ativo && <FontAwesomeIcon icon={faCheck} className="text-ouro-400" />}
            </label>
          )
        })}
      </fieldset>
    </div>
  )
}
