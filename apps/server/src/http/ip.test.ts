import { describe, expect, test } from 'bun:test'
import { criarListaProxies, PROXIES_PADRAO, resolverIp } from './ip.ts'

const lista = criarListaProxies(PROXIES_PADRAO)
const cab = (xff?: string) => new Headers(xff ? { 'x-forwarded-for': xff } : {})
const comProxy = { cabecalhoIp: 'x-forwarded-for', proxiesConfiaveis: PROXIES_PADRAO }
const semProxy = { cabecalhoIp: null, proxiesConfiaveis: PROXIES_PADRAO }

describe('resolverIp', () => {
  test('sem proxy configurado, vale sempre o IP da ligação', () => {
    expect(resolverIp('203.0.113.7', cab('1.2.3.4'), semProxy, lista)).toBe('203.0.113.7')
  })

  test('com proxy confiável, usa o primeiro IP de fora a contar da direita', () => {
    expect(resolverIp('127.0.0.1', cab('198.51.100.9'), comProxy, lista)).toBe('198.51.100.9')
    // O cliente pôs um IP falso à esquerda; o proxy acrescentou o verdadeiro.
    expect(resolverIp('10.0.0.2', cab('1.1.1.1, 198.51.100.9'), comProxy, lista)).toBe(
      '198.51.100.9',
    )
    // Dois proxies internos seguidos.
    expect(resolverIp('10.0.0.2', cab('198.51.100.9, 172.16.0.5'), comProxy, lista)).toBe(
      '198.51.100.9',
    )
  })

  test('o cabeçalho de quem não é proxy confiável é ignorado', () => {
    expect(resolverIp('203.0.113.7', cab('1.2.3.4'), comProxy, lista)).toBe('203.0.113.7')
  })

  test('IPv4 mapeado em IPv6 e valores inválidos', () => {
    expect(resolverIp('::ffff:127.0.0.1', cab('198.51.100.9'), comProxy, lista)).toBe(
      '198.51.100.9',
    )
    expect(resolverIp('127.0.0.1', cab('não-é-ip'), comProxy, lista)).toBe('127.0.0.1')
    expect(resolverIp('127.0.0.1', cab(), comProxy, lista)).toBe('127.0.0.1')
  })

  test('lista de proxies inválida falha cedo', () => {
    expect(() => criarListaProxies(['abc'])).toThrow('TRUSTED_PROXIES')
  })
})
