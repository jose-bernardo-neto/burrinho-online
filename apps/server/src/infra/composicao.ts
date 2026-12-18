import { CaixaEmailMemoria } from '../adaptadores/email/memoria.ts'
import { EmailSmtp } from '../adaptadores/email/smtp.ts'
import { armazenamentoMemoria } from '../adaptadores/memoria/armazenamento.ts'
import { armazenamentoRedis } from '../adaptadores/redis/armazenamento.ts'
import type { Armazenamento } from '../portas/armazenamento.ts'
import type { PortaEmail } from '../portas/email.ts'

export type ConfigEmail = { tipo: 'smtp'; url: string; remetente: string } | { tipo: 'memoria' }

export interface ConfigInfra {
  /** Sem REDIS_URL, o estado ao vivo fica em memória (uma só instância). */
  redisUrl: string | null
  redisPrefixo: string
  email: ConfigEmail
}

/**
 * Escolhe os adaptadores pelas variáveis de ambiente. Em produção o email tem de
 * ser SMTP: a caixa em memória mostra os links por HTTP (só serve para desenvolver).
 */
export function configInfraDoAmbiente(env: Record<string, string | undefined>): ConfigInfra {
  const producao = env.NODE_ENV === 'production'
  const smtp = env.SMTP_URL?.trim()
  let email: ConfigEmail
  if (smtp) {
    const remetente = env.EMAIL_FROM?.trim()
    if (!remetente)
      throw new Error('EMAIL_FROM em falta (ex.: "Burrinho <nao-responder@exemplo.ao>").')
    email = { tipo: 'smtp', url: smtp, remetente }
  } else if (producao) {
    throw new Error('SMTP_URL em falta: em produção os emails de verificação têm de ser enviados.')
  } else {
    email = { tipo: 'memoria' }
  }
  return {
    redisUrl: env.REDIS_URL?.trim() || null,
    redisPrefixo: env.REDIS_PREFIX?.trim() || 'burrinho',
    email,
  }
}

export interface Infra {
  armazenamento: Armazenamento
  email: PortaEmail
  /** Só com email em memória (desenvolvimento): exposta em /api/dev/emails. */
  caixaDev: CaixaEmailMemoria | null
}

export async function montarInfra(config: ConfigInfra, inatividadeMs: number): Promise<Infra> {
  const armazenamento = config.redisUrl
    ? await armazenamentoRedis({
        url: config.redisUrl,
        prefixo: config.redisPrefixo,
        inatividadeMs,
      })
    : armazenamentoMemoria()

  if (config.email.tipo === 'smtp') {
    return {
      armazenamento,
      email: EmailSmtp.deUrl(config.email.url, config.email.remetente),
      caixaDev: null,
    }
  }
  const caixa = new CaixaEmailMemoria({ avisarNaConsola: true })
  return { armazenamento, email: caixa, caixaDev: caixa }
}
