import { Elysia } from 'elysia'
import type { Contadores } from '../portas/armazenamento.ts'

export interface RegraTaxa {
  janelaMs: number
  max: number
}

export interface RegrasLimite {
  /** Criar partidas locais (sem sessão). */
  criarPartida: RegraTaxa
  /** Consultar salas pelo código (dificulta adivinhar códigos). */
  verSala: RegraTaxa
  /** Criar, entrar e as outras mutações de salas. */
  mutarSala: RegraTaxa
}

export const REGRAS_LIMITE: RegrasLimite = {
  criarPartida: { janelaMs: 60_000, max: 20 },
  verSala: { janelaMs: 60_000, max: 60 },
  mutarSala: { janelaMs: 60_000, max: 60 },
}

/**
 * Rate limit por IP das rotas de jogo (as de /api/auth têm o do Better Auth).
 * Os contadores vêm da porta `Contadores`: em Redis, o limite vale para todas as
 * instâncias juntas.
 */
export function limitesApi(
  contadores: Contadores,
  regras: RegrasLimite,
  ipDe: (request: Request) => string | null,
) {
  const escolher = (metodo: string, caminho: string): [string, RegraTaxa] | null => {
    if (caminho === '/api/partidas' && metodo === 'POST') return ['partida', regras.criarPartida]
    if (caminho.startsWith('/api/salas')) {
      return metodo === 'GET' ? ['ver-sala', regras.verSala] : ['mutar-sala', regras.mutarSala]
    }
    return null
  }

  return new Elysia({ name: 'limites-api' }).onRequest(async ({ request, set }) => {
    const escolha = escolher(request.method, new URL(request.url).pathname)
    if (!escolha) return
    const [nome, regra] = escolha
    const ip = ipDe(request) ?? 'desconhecido'
    const n = await contadores.incrementar(`api:${nome}:${ip}`, regra.janelaMs)
    if (n <= regra.max) return
    set.status = 429
    set.headers['retry-after'] = String(Math.ceil(regra.janelaMs / 1000))
    return { ok: false, erro: 'DEMASIADOS_PEDIDOS' }
  })
}
