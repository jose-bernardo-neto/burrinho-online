import { anonymousClient } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'

/** Cliente do Better Auth (mesma origem: /api/auth, cookies de sessão). */
export const authCliente = createAuthClient({
  baseURL: typeof window === 'undefined' ? undefined : window.location.origin,
  basePath: '/api/auth',
  plugins: [anonymousClient()],
})

export const useSessao = authCliente.useSession

export interface UtilizadorSessao {
  id: string
  name: string
  email: string
  image?: string | null
  isAnonymous?: boolean | null
}

/** Garante uma sessão (cria uma anónima se não houver nenhuma). */
export async function garantirSessao(): Promise<boolean> {
  const atual = await authCliente.getSession()
  if (atual.data?.user) return true
  const r = await authCliente.signIn.anonymous()
  return !r.error
}

const MENSAGENS: Record<string, string> = {
  USER_ALREADY_EXISTS: 'Já existe uma conta com esse email.',
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: 'Já existe uma conta com esse email.',
  INVALID_EMAIL_OR_PASSWORD: 'Email ou palavra-passe errados.',
  INVALID_EMAIL: 'Esse email não é válido.',
  PASSWORD_TOO_SHORT: 'A palavra-passe tem de ter pelo menos 8 caracteres.',
  PASSWORD_TOO_LONG: 'A palavra-passe é demasiado longa.',
  INVALID_TOKEN: 'O link expirou ou não é válido. Pede outro.',
  TOO_MANY_REQUESTS: 'Demasiadas tentativas. Espera um bocado.',
  EMAIL_NOT_VERIFIED: 'Ainda não confirmaste o email. Enviámos-te um link novo.',
}

/** Mensagem em pt-PT para um erro do Better Auth. */
export function mensagemErroAuth(erro: { code?: string; status?: number } | null): string {
  if (!erro) return ''
  if (erro.status === 429) return MENSAGENS.TOO_MANY_REQUESTS as string
  return (erro.code && MENSAGENS[erro.code]) || 'Algo correu mal. Tenta outra vez.'
}
