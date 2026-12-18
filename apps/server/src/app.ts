import type { ConfigPublica, TemaResumo } from '@burrinho/shared'
import { Elysia, t } from 'elysia'
import type { CaixaEmailMemoria } from './adaptadores/email/memoria.ts'
import { type Auth, CABECALHO_IP_INTERNO, type ConfigAuth, origensPermitidas } from './auth/auth.ts'
import type { TemaCarregado } from './dicionario/carregar.ts'
import { rotasEstaticas } from './http/estaticos.ts'
import { criarListaProxies, resolverIp } from './http/ip.ts'
import { limitesApi, REGRAS_LIMITE, type RegrasLimite } from './http/limitador.ts'
import { rotasPartidas } from './http/partidas.ts'
import { rotasSalas } from './http/salas.ts'
import { type Relogio, relogioReal } from './partidas/agendador.ts'
import type { GestorPartidas } from './partidas/gestor.ts'
import type { Contadores } from './portas/armazenamento.ts'
import type { GestorSalas } from './salas/gestor-salas.ts'
import { rotasWs } from './ws/rotas.ts'

export interface DependenciasApp {
  temas: ReadonlyMap<string, TemaCarregado>
  gestor: GestorPartidas
  salas: GestorSalas
  auth: Auth
  configAuth: ConfigAuth
  /** Contadores do rate limit das rotas de jogo (memória ou Redis). */
  contadores: Contadores
  relogio?: Relogio
  /** Pasta com o build da SPA; sem ela, o servidor só expõe a API e o WebSocket. */
  pastaEstaticos?: string | null
  /** Rate limit por IP das rotas de jogo; por omissão segue `configAuth.limitarTaxa`. */
  regrasLimite?: RegrasLimite | null
  /**
   * Caixa de email em memória, exposta em GET /api/dev/emails. Só em
   * desenvolvimento e testes (em produção o email é sempre SMTP).
   */
  caixaDev?: CaixaEmailMemoria | null
}

/**
 * Política de conteúdo da SPA: só recursos da própria origem (o build não tem
 * scripts inline nem CDNs). Imagens https para os avatares do login social.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

export function criarApp({
  temas,
  gestor,
  salas,
  auth,
  configAuth,
  contadores,
  relogio = relogioReal,
  pastaEstaticos,
  regrasLimite = configAuth.limitarTaxa ? REGRAS_LIMITE : null,
  caixaDev = null,
}: DependenciasApp) {
  const resumoTemas: TemaResumo[] = [...temas.values()].map(({ slug, nome }) => ({ slug, nome }))
  const configPublica: ConfigPublica = {
    sociais: [
      ...(configAuth.google ? (['google'] as const) : []),
      ...(configAuth.facebook ? (['facebook'] as const) : []),
    ],
  }

  const proxies = criarListaProxies(configAuth.proxiesConfiaveis)
  const ref: { servidor: Bun.Server<unknown> | null } = { servidor: null }
  /** IP do cliente: da ligação TCP, ou do cabeçalho do proxy se este for confiável. */
  const ipDe = (request: Request): string | null =>
    resolverIp(
      ref.servidor?.requestIP(request)?.address ?? null,
      request.headers,
      configAuth,
      proxies,
    )

  /** O Better Auth lê o IP de um cabeçalho interno; o do cliente é sempre descartado. */
  const pedidoAuth = ({ request }: { request: Request }) => {
    const cabecalhos = new Headers(request.headers)
    cabecalhos.delete(CABECALHO_IP_INTERNO)
    const ip = ipDe(request)
    if (ip) cabecalhos.set(CABECALHO_IP_INTERNO, ip)
    return auth.handler(new Request(request, { headers: cabecalhos }))
  }

  const app = new Elysia()
    .onStart((instancia) => {
      ref.servidor = instancia.server
    })
    .onRequest(({ set }) => {
      set.headers['x-content-type-options'] = 'nosniff'
      set.headers['referrer-policy'] = 'strict-origin-when-cross-origin'
      set.headers['x-frame-options'] = 'DENY'
      set.headers['content-security-policy'] = CSP
      if (configAuth.cookiesSeguros) {
        set.headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains'
      }
    })
    .use(regrasLimite ? limitesApi(contadores, regrasLimite, ipDe) : new Elysia())
    // Por método (e não com .all): no Elysia um GET /* dos estáticos ganharia ao .all.
    .get('/api/auth/*', pedidoAuth)
    .post('/api/auth/*', pedidoAuth)
    .get('/api/saude', () => ({ ok: true }))
    .get('/api/temas', () => resumoTemas)
    .get('/api/config', () => configPublica)
    .use(rotasPartidas(gestor))
    .use(rotasSalas(salas, auth))
    .use(
      rotasWs({
        partidas: gestor,
        salas,
        auth,
        relogio,
        origens: origensPermitidas(configAuth),
      }),
    )

  if (caixaDev) {
    app.get('/api/dev/emails', ({ query }) => caixaDev.listar(query.para), {
      query: t.Object({ para: t.Optional(t.String()) }),
    })
  }

  return pastaEstaticos ? app.use(rotasEstaticas(pastaEstaticos, configAuth.urlBase)) : app
}
