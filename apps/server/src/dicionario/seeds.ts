import { dobrar, limparEspacos } from '@burrinho/shared'
import animais from '../../seeds/animais.json'
import frutas from '../../seeds/frutas.json'
import paises from '../../seeds/paises.json'

/**
 * Ficheiro de seed de um tema. Cada entrada é uma lista de grafias:
 * a primeira é a principal (pt-PT), as restantes são variantes (ex.: pt-BR).
 */
export interface SeedTema {
  slug: string
  nome: string
  entradas: string[][]
}

export const SEEDS: readonly SeedTema[] = [paises, animais, frutas]

const FORMATO_SLUG = /^[a-z]+$/
/** Grafia dobrada: blocos de letras separados por um único espaço ou hífen. */
const FORMATO_GRAFIA = /^[A-ZÇ]+(?:[ -][A-ZÇ]+)*$/

/** Id estável de uma entrada, derivado da grafia principal (ex.: "paises:guine-bissau"). */
export function idEntrada(slug: string, principal: string): string {
  return `${slug}:${dobrar(principal, false).toLowerCase().replaceAll(' ', '-')}`
}

/** Devolve a lista de problemas do seed (vazia = válido). */
export function validarSeed(seed: SeedTema): string[] {
  const problemas: string[] = []
  if (!FORMATO_SLUG.test(seed.slug)) problemas.push(`slug inválido: "${seed.slug}"`)
  if (seed.nome.trim() === '') problemas.push('nome vazio')
  if (seed.entradas.length === 0) problemas.push('sem entradas')

  const ids = new Map<string, string>()
  /** Chave sem acentos → entrada dona. Variantes da mesma entrada podem coincidir. */
  const chaves = new Map<string, { id: string; grafia: string }>()

  for (const grafias of seed.entradas) {
    const principal = grafias[0]
    if (principal === undefined) {
      problemas.push('entrada sem grafias')
      continue
    }

    const id = idEntrada(seed.slug, principal)
    const idExistente = ids.get(id)
    if (idExistente) problemas.push(`id repetido "${id}": "${idExistente}" e "${principal}"`)
    ids.set(id, principal)

    if (new Set(grafias).size !== grafias.length) {
      problemas.push(`grafias repetidas em "${principal}"`)
    }

    for (const grafia of grafias) {
      if (limparEspacos(grafia) !== grafia) problemas.push(`espaços a mais em "${grafia}"`)
      if (!FORMATO_GRAFIA.test(dobrar(grafia, true))) {
        problemas.push(`caracteres inválidos em "${grafia}"`)
      }

      const chave = dobrar(grafia, false)
      const dono = chaves.get(chave)
      if (dono && dono.id !== id) problemas.push(`"${grafia}" colide com "${dono.grafia}"`)
      if (!dono) chaves.set(chave, { id, grafia })
    }
  }

  return problemas
}

/** Hash do conteúdo do seed, para detetar alterações entre arranques. */
export function versaoSeed(seed: SeedTema): string {
  return new Bun.CryptoHasher('sha256').update(JSON.stringify(seed)).digest('hex')
}
