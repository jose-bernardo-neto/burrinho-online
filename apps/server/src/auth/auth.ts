import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { anonymous } from 'better-auth/plugins'
import type { BaseDados } from '../db/ligacao.ts'
import * as schema from '../db/schema.ts'
import { PROXIES_PADRAO } from '../http/ip.ts'
import type { Contadores } from '../portas/armazenamento.ts'
import type { PortaEmail } from '../portas/email.ts'

export interface CredenciaisOAuth {
  clientId: string
  clientSecret: string
}

export interface ConfigAuth {
  /** Segredo para assinar cookies e tokens (≥ 32 caracteres em produção). */
  segredo: string
  /** URL pública da aplicação (ex.: https://burrinho.exemplo.ao). */
  urlBase: string
  /** Origens autorizadas a chamar a API com cookies (além de `urlBase`). */
  origensConfiaveis: string[]
  google: CredenciaisOAuth | null
  facebook: CredenciaisOAuth | null
  /** Rate limit do Better Auth (rotas /api/auth/*). */
  limitarTaxa: boolean
  /** Cabeçalho de onde ler o IP do cliente quando há reverse proxy (ex.: x-forwarded-for). */
  cabecalhoIp: string | null
  /** Só se aceita `cabecalhoIp` de pedidos vindos destes endereços/redes (CIDR). */
  proxiesConfiaveis: string[]
  /** Cookies só por HTTPS. */
  cookiesSeguros: boolean
  /** Chamado quando um convidado anónimo cria conta ou entra numa (ids antigo → novo). */
  aoLigarConta?: (anonimoId: string, novoId: string) => void | Promise<void>
}

/** Adaptadores de que o Better Auth precisa (portas). */
export interface DependenciasAuth {
  email: PortaEmail
  /** Contadores do rate limit; partilhados entre instâncias quando são Redis. */
  contadores?: Contadores
}

/** Cabeçalho que a app preenche com o IP da ligação (o do cliente é sempre descartado). */
export const CABECALHO_IP_INTERNO = 'x-burrinho-ip-cliente'

const SEGREDO_DEV = 'burrinho-segredo-de-desenvolvimento-nao-usar-em-producao'

const credenciais = (id?: string, segredo?: string): CredenciaisOAuth | null =>
  id && segredo ? { clientId: id, clientSecret: segredo } : null

/** Lê a configuração das variáveis de ambiente; falha cedo se faltar algo em produção. */
export function configAuthDoAmbiente(env: Record<string, string | undefined>): ConfigAuth {
  const producao = env.NODE_ENV === 'production'
  const segredo = env.BETTER_AUTH_SECRET ?? (producao ? '' : SEGREDO_DEV)
  if (segredo.length < 32) {
    throw new Error('BETTER_AUTH_SECRET em falta ou curto (mínimo 32 caracteres).')
  }
  const urlBase = env.BETTER_AUTH_URL ?? (producao ? '' : 'http://localhost:5173')
  if (!urlBase) throw new Error('BETTER_AUTH_URL em falta (URL pública da aplicação).')

  return {
    segredo,
    urlBase,
    // Em desenvolvimento, 127.0.0.1 também serve (dá cookies separados de localhost,
    // útil para testar dois jogadores no mesmo browser).
    origensConfiaveis: (
      env.TRUSTED_ORIGINS ??
      (producao ? '' : 'http://127.0.0.1:5173,http://localhost:3000,http://127.0.0.1:3000')
    )
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean),
    google: credenciais(env.GOOGLE_CLIENT_ID, env.GOOGLE_CLIENT_SECRET),
    facebook: credenciais(env.FACEBOOK_CLIENT_ID, env.FACEBOOK_CLIENT_SECRET),
    limitarTaxa: env.AUTH_RATE_LIMIT ? env.AUTH_RATE_LIMIT !== 'off' : producao,
    cabecalhoIp: env.TRUST_PROXY_HEADER?.trim() || null,
    proxiesConfiaveis: env.TRUSTED_PROXIES
      ? env.TRUSTED_PROXIES.split(',')
          .map((x) => x.trim())
          .filter(Boolean)
      : PROXIES_PADRAO,
    cookiesSeguros: urlBase.startsWith('https://'),
  }
}

/** Todas as origens de onde aceitamos pedidos com cookies (HTTP e WebSocket). */
export const origensPermitidas = (config: ConfigAuth): string[] => [
  new URL(config.urlBase).origin,
  ...config.origensConfiaveis,
]

export function criarAuth(db: BaseDados, config: ConfigAuth, deps: DependenciasAuth) {
  const { email, contadores } = deps
  return betterAuth({
    appName: 'Burrinho Online',
    secret: config.segredo,
    baseURL: config.urlBase,
    basePath: '/api/auth',
    trustedOrigins: origensPermitidas(config),
    database: drizzleAdapter(db, {
      provider: 'sqlite',
      schema: {
        user: schema.utilizadores,
        session: schema.sessoes,
        account: schema.contas,
        verification: schema.verificacoes,
      },
    }),
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      // Só entra quem confirmou o email (sem isto, qualquer um registava o email de outro).
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        await email.enviar({
          para: user.email,
          assunto: 'Burrinho Online — recuperar a palavra-passe',
          texto: `Para escolheres uma palavra-passe nova, abre: ${url}`,
        })
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      // Ao tentar entrar sem ter confirmado, volta a mandar o link.
      sendOnSignIn: true,
      autoSignInAfterVerification: true,
      sendVerificationEmail: async ({ user, url }) => {
        await email.enviar({
          para: user.email,
          assunto: 'Burrinho Online — confirma o teu email',
          texto: `Para confirmares o teu email, abre: ${url}`,
        })
      },
    },
    socialProviders: {
      ...(config.google && { google: { ...config.google, prompt: 'select_account' as const } }),
      ...(config.facebook && { facebook: config.facebook }),
    },
    account: {
      // Sem trustedProviders: só se liga a uma conta existente quando o fornecedor
      // garante que o email está verificado (o Google garante; o Facebook não).
      accountLinking: { enabled: true },
      // Os tokens do Google/Facebook ficam cifrados (com o BETTER_AUTH_SECRET) na base.
      encryptOAuthTokens: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
    },
    plugins: [
      anonymous({
        emailDomainName: 'convidado.burrinho.invalid',
        generateName: () => 'Convidado',
        onLinkAccount: ({ anonymousUser, newUser }) => {
          config.aoLigarConta?.(anonymousUser.user.id, newUser.user.id)
        },
      }),
    ],
    rateLimit: {
      enabled: config.limitarTaxa,
      window: 60,
      max: 100,
      ...(contadores && {
        customStorage: {
          consume: async (chave: string, regra: { window: number; max: number }) => {
            const n = await contadores.incrementar(`auth:${chave}`, regra.window * 1000)
            return n <= regra.max
              ? { allowed: true, retryAfter: null }
              : { allowed: false, retryAfter: regra.window }
          },
        },
      }),
      customRules: {
        '/sign-in/email': { window: 60, max: 10 },
        '/sign-up/email': { window: 60, max: 5 },
        '/sign-in/anonymous': { window: 60, max: 10 },
        '/request-password-reset': { window: 300, max: 3 },
      },
    },
    advanced: {
      // Por omissão o Better Auth desliga esta verificação quando NODE_ENV=test;
      // queremos o mesmo comportamento em testes e em produção.
      disableOriginCheck: false,
      useSecureCookies: config.cookiesSeguros,
      // A app resolve o IP (com a lista de proxies confiáveis) e escreve-o aqui.
      ipAddress: { ipAddressHeaders: [CABECALHO_IP_INTERNO] },
    },
    telemetry: { enabled: false },
  })
}

export type Auth = ReturnType<typeof criarAuth>

export interface Utilizador {
  id: string
  nome: string
  anonimo: boolean
}

/** Utilizador da sessão do pedido (cookie), ou `null`. */
export async function utilizadorDoPedido(
  auth: Auth,
  cabecalhos: Headers,
): Promise<Utilizador | null> {
  const sessao = await auth.api.getSession({ headers: cabecalhos }).catch(() => null)
  if (!sessao) return null
  return {
    id: sessao.user.id,
    nome: sessao.user.name,
    anonimo: Boolean((sessao.user as { isAnonymous?: boolean | null }).isAnonymous),
  }
}
