import type { TemaResumo } from '@burrinho/shared'
import { Elysia } from 'elysia'
import type { TemaCarregado } from './dicionario/carregar.ts'

export interface DependenciasApp {
  temas: ReadonlyMap<string, TemaCarregado>
}

export function criarApp({ temas }: DependenciasApp) {
  const resumoTemas: TemaResumo[] = [...temas.values()].map(({ slug, nome }) => ({ slug, nome }))

  return new Elysia().get('/api/saude', () => ({ ok: true })).get('/api/temas', () => resumoTemas)
}
