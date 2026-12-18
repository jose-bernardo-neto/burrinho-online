import { describe, expect, test } from 'bun:test'
import { configAuthDoAmbiente } from '../auth/auth.ts'
import { configInfraDoAmbiente } from './composicao.ts'

describe('configuração pelo ambiente', () => {
  test('em produção o email tem de ser SMTP', () => {
    expect(() => configInfraDoAmbiente({ NODE_ENV: 'production' })).toThrow('SMTP_URL')
    expect(() =>
      configInfraDoAmbiente({ NODE_ENV: 'production', SMTP_URL: 'smtps://u:p@smtp.x:465' }),
    ).toThrow('EMAIL_FROM')
    expect(
      configInfraDoAmbiente({
        NODE_ENV: 'production',
        SMTP_URL: 'smtps://u:p@smtp.x:465',
        EMAIL_FROM: 'Burrinho <nao-responder@x.ao>',
      }).email,
    ).toEqual({
      tipo: 'smtp',
      url: 'smtps://u:p@smtp.x:465',
      remetente: 'Burrinho <nao-responder@x.ao>',
    })
  })

  test('em desenvolvimento usa a caixa em memória; Redis só com REDIS_URL', () => {
    expect(configInfraDoAmbiente({})).toEqual({
      redisUrl: null,
      redisPrefixo: 'burrinho',
      email: { tipo: 'memoria' },
    })
    expect(
      configInfraDoAmbiente({ REDIS_URL: 'redis://r:6379', REDIS_PREFIX: 'b2' }),
    ).toMatchObject({
      redisUrl: 'redis://r:6379',
      redisPrefixo: 'b2',
    })
  })

  test('proxies confiáveis: padrão privado, ou a lista dada', () => {
    expect(configAuthDoAmbiente({}).proxiesConfiaveis).toContain('127.0.0.0/8')
    expect(
      configAuthDoAmbiente({ TRUSTED_PROXIES: '10.1.2.3, 10.9.0.0/16' }).proxiesConfiaveis,
    ).toEqual(['10.1.2.3', '10.9.0.0/16'])
  })
})
