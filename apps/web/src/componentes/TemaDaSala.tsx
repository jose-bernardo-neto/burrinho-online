import type { RegrasSala, TemaResumo } from '@burrinho/shared'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { faAppleWhole, faEarthEurope, faLayerGroup, faPaw } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useEffect, useState } from 'react'
import { obterTemas } from '../lib/api.ts'

export const ICONES_TEMA: Record<string, IconDefinition> = {
  paises: faEarthEurope,
  animais: faPaw,
  frutas: faAppleWhole,
}

// Os temas quase nunca mudam: um só pedido por visita.
let pedidoTemas: Promise<TemaResumo[]> | null = null
const temas = () => {
  pedidoTemas ??= obterTemas().catch((e) => {
    pedidoTemas = null
    throw e
  })
  return pedidoTemas
}

/** Nome legível do tema ("Países") a partir do slug guardado na sala. */
export function useNomeTema(slug: string | undefined): string {
  const [nome, setNome] = useState('')
  useEffect(() => {
    if (!slug) return
    let ativo = true
    temas()
      .then((lista) => ativo && setNome(lista.find((t) => t.slug === slug)?.nome ?? slug))
      .catch(() => ativo && setNome(slug))
    return () => {
      ativo = false
    }
  }, [slug])
  return slug ? nome : ''
}

/** Cartão com o tema da sala e as regras principais, para quem vai entrar ou está à espera. */
export function TemaDaSala({ regras }: { regras: RegrasSala }) {
  const nome = useNomeTema(regras.tema)
  return (
    <div
      className="flex animate-entrar items-center gap-4 rounded-2xl border border-rubi-500/30 bg-rubi-500/10 px-4 py-3"
      data-testid="tema-sala"
    >
      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-rubi-500 text-sobre-primaria text-xl shadow-lg">
        <FontAwesomeIcon icon={ICONES_TEMA[regras.tema] ?? faLayerGroup} />
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-breu-400 text-xs uppercase tracking-wider">Vamos jogar com</span>
        <span className="truncate font-display text-2xl text-tinta uppercase">{nome || '…'}</span>
        <span className="text-breu-300 text-xs">
          {regras.tempoJogadaSeg}s por jogada · acentos{' '}
          {regras.exigirAcentos ? 'exigidos' : 'ignorados'}
        </span>
      </span>
    </div>
  )
}
