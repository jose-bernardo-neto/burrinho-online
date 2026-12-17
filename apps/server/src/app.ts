import type { TemaResumo } from '@burrinho/shared'
import { Elysia } from 'elysia'
import type { TemaCarregado } from './dicionario/carregar.ts'
import { rotasEstaticas } from './http/estaticos.ts'
import { rotasPartidas } from './http/partidas.ts'
import { type Relogio, relogioReal } from './partidas/agendador.ts'
import type { GestorPartidas } from './partidas/gestor.ts'
import { rotasWs } from './ws/rotas.ts'

export interface DependenciasApp {
  temas: ReadonlyMap<string, TemaCarregado>
  gestor: GestorPartidas
  relogio?: Relogio
  /** Pasta com o build da SPA; sem ela, o servidor só expõe a API e o WebSocket. */
  pastaEstaticos?: string | null
}

export function criarApp({
  temas,
  gestor,
  relogio = relogioReal,
  pastaEstaticos,
}: DependenciasApp) {
  const resumoTemas: TemaResumo[] = [...temas.values()].map(({ slug, nome }) => ({ slug, nome }))

  const app = new Elysia()
    .get('/api/saude', () => ({ ok: true }))
    .get('/api/temas', () => resumoTemas)
    .use(rotasPartidas(gestor))
    .use(rotasWs(gestor, relogio))

  return pastaEstaticos ? app.use(rotasEstaticas(pastaEstaticos)) : app
}
