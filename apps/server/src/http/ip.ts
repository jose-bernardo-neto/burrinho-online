import { BlockList, isIP } from 'node:net'

/** Por omissão confia em proxies na própria máquina ou em redes privadas (Docker, LAN). */
export const PROXIES_PADRAO = [
  '127.0.0.0/8',
  '10.0.0.0/8',
  '172.16.0.0/12',
  '192.168.0.0/16',
  '::1/128',
  'fc00::/7',
]

export interface ConfigIp {
  /** Cabeçalho que o proxy preenche (ex.: x-forwarded-for); `null` = sem proxy. */
  cabecalhoIp: string | null
  /** Endereços/redes (CIDR) de onde se aceita esse cabeçalho. */
  proxiesConfiaveis: string[]
}

const semMapeamento = (ip: string) => ip.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, '')

export function criarListaProxies(entradas: string[]): BlockList {
  const lista = new BlockList()
  for (const entrada of entradas) {
    const [endereco = '', prefixo] = entrada.trim().split('/')
    const familia = isIP(endereco)
    if (familia === 0) throw new Error(`TRUSTED_PROXIES: entrada inválida "${entrada}"`)
    const tipo = familia === 4 ? 'ipv4' : 'ipv6'
    if (prefixo === undefined) lista.addAddress(endereco, tipo)
    else lista.addSubnet(endereco, Number(prefixo), tipo)
  }
  return lista
}

const confia = (lista: BlockList, ip: string) => {
  const limpo = semMapeamento(ip)
  const familia = isIP(limpo)
  return familia !== 0 && lista.check(limpo, familia === 4 ? 'ipv4' : 'ipv6')
}

/**
 * IP do cliente. O cabeçalho do proxy só vale quando o pedido vem de um proxy
 * confiável; lê-se da direita para a esquerda, saltando os proxies, e fica o
 * primeiro endereço de fora (o que está à esquerda pode ser forjado pelo cliente).
 * Sem proxy, vale sempre o IP da ligação TCP.
 */
export function resolverIp(
  ipLigacao: string | null,
  cabecalhos: Headers,
  config: ConfigIp,
  lista: BlockList,
): string | null {
  const ligacao = ipLigacao ? semMapeamento(ipLigacao) : null
  if (!config.cabecalhoIp || !ligacao || !confia(lista, ligacao)) return ligacao

  const valor = cabecalhos.get(config.cabecalhoIp)
  if (!valor) return ligacao
  const cadeia = valor
    .split(',')
    .map((x) => semMapeamento(x.trim()))
    .filter(Boolean)
  for (let i = cadeia.length - 1; i >= 0; i--) {
    const ip = cadeia[i] as string
    if (isIP(ip) === 0) return ligacao
    if (!confia(lista, ip)) return ip
  }
  return cadeia[0] ?? ligacao
}
