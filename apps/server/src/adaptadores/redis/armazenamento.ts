import { RedisClient } from 'bun'
import type {
  Armazenamento,
  Barramento,
  ColecaoVersionada,
  Contadores,
  OpcoesGuardar,
  OuvinteCanal,
  Presencas,
  Registo,
} from '../../portas/armazenamento.ts'

/*
 * Adaptadores Redis. As operações que precisam de ser atómicas (compare-and-set,
 * contadores com expiração) são scripts Lua. As chaves derivadas (índice por dono)
 * são calculadas dentro do script, por isso isto assume um Redis sem cluster.
 */

const LUA_GUARDAR = `
local v = tonumber(redis.call('HGET', KEYS[1], 'v') or '0')
if v ~= tonumber(ARGV[1]) then return -1 end
local nova = v + 1
redis.call('HSET', KEYS[1], 'd', ARGV[2], 'v', nova, 'a', ARGV[3])
if ARGV[5] == '1' then
  local antigo = redis.call('HGET', KEYS[1], 'o')
  if antigo and antigo ~= ARGV[6] then redis.call('SREM', ARGV[7] .. antigo, ARGV[8]) end
  if ARGV[6] == '' then
    redis.call('HDEL', KEYS[1], 'o')
  else
    redis.call('HSET', KEYS[1], 'o', ARGV[6])
    redis.call('SADD', ARGV[7] .. ARGV[6], ARGV[8])
  end
end
if tonumber(ARGV[4]) > 0 then redis.call('PEXPIRE', KEYS[1], ARGV[4]) end
return nova
`

const LUA_APAGAR = `
local dono = redis.call('HGET', KEYS[1], 'o')
if dono then redis.call('SREM', ARGV[1] .. dono, ARGV[2]) end
return redis.call('DEL', KEYS[1])
`

const LUA_TOCAR = `
if redis.call('EXISTS', KEYS[1]) == 0 then return 0 end
redis.call('HSET', KEYS[1], 'a', ARGV[1])
if tonumber(ARGV[2]) > 0 then redis.call('PEXPIRE', KEYS[1], ARGV[2]) end
return 1
`

const LUA_INCREMENTAR = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
return n
`

const LUA_PRESENCA = `
local n = redis.call('HINCRBY', KEYS[1], ARGV[1], ARGV[2])
if n <= 0 then redis.call('HDEL', KEYS[1], ARGV[1]) end
redis.call('PEXPIRE', KEYS[1], ARGV[3])
return n
`

const avaliar = (
  cliente: RedisClient,
  script: string,
  chave: string,
  ...args: (string | number)[]
) => cliente.send('EVAL', [script, '1', chave, ...args.map(String)])

/** Documentos versionados num hash por id: d (JSON), v (versão), a (atividade), o (dono). */
export class ColecaoRedis<T> implements ColecaoVersionada<T> {
  readonly #registo: string
  readonly #dono: string

  /** @param ttlMs expiração renovada a cada escrita (0 = sem expiração). */
  constructor(
    readonly cliente: RedisClient,
    prefixo: string,
    readonly ttlMs: number,
  ) {
    this.#registo = `${prefixo}:r:`
    this.#dono = `${prefixo}:dono:`
  }

  async obter(id: string): Promise<Registo<T> | null> {
    const h = await this.cliente.hgetall(this.#registo + id)
    if (!h.d || !h.v) return null
    return {
      dados: JSON.parse(h.d) as T,
      versao: Number(h.v),
      atividade: Number(h.a ?? 0),
      dono: h.o ?? null,
    }
  }

  async guardar(id: string, dados: T, opcoes: OpcoesGuardar): Promise<number | null> {
    const definirDono = opcoes.dono !== undefined
    const nova = Number(
      await avaliar(
        this.cliente,
        LUA_GUARDAR,
        this.#registo + id,
        opcoes.versaoEsperada,
        JSON.stringify(dados),
        opcoes.atividade,
        this.ttlMs,
        definirDono ? '1' : '0',
        opcoes.dono ?? '',
        this.#dono,
        id,
      ),
    )
    return nova < 0 ? null : nova
  }

  async tocar(id: string, atividade: number): Promise<void> {
    await avaliar(this.cliente, LUA_TOCAR, this.#registo + id, atividade, this.ttlMs)
  }

  async apagar(id: string): Promise<void> {
    await avaliar(this.cliente, LUA_APAGAR, this.#registo + id, this.#dono, id)
  }

  async ids(): Promise<string[]> {
    const ids: string[] = []
    let cursor = '0'
    do {
      const [proximo, chaves] = await this.cliente.scan(
        cursor,
        'MATCH',
        `${this.#registo}*`,
        'COUNT',
        500,
      )
      cursor = proximo
      for (const chave of chaves) ids.push(chave.slice(this.#registo.length))
    } while (cursor !== '0')
    return ids
  }

  async idsDoDono(dono: string): Promise<string[]> {
    const ids = await this.cliente.smembers(this.#dono + dono)
    const vivos: string[] = []
    for (const id of ids) {
      // O registo pode ter expirado: limpa o índice.
      if (await this.cliente.exists(this.#registo + id)) vivos.push(id)
      else await this.cliente.srem(this.#dono + dono, id)
    }
    return vivos
  }
}

/**
 * Pub/sub do Redis. Uma ligação dedicada às subscrições (exigência do Redis) e
 * uma subscrição por canal, partilhada pelos ouvintes locais.
 */
export class BarramentoRedis implements Barramento {
  readonly #canais = new Map<string, Set<OuvinteCanal>>()
  #subscritor: Promise<RedisClient> | null = null
  #fechado = false

  constructor(
    readonly cliente: RedisClient,
    readonly prefixo: string,
  ) {}

  async publicar(canal: string, mensagem: string): Promise<void> {
    await this.cliente.publish(`${this.prefixo}:${canal}`, mensagem)
  }

  async subscrever(canal: string, ouvinte: OuvinteCanal): Promise<() => Promise<void>> {
    const envolto: OuvinteCanal = (m) => ouvinte(m)
    let ouvintes = this.#canais.get(canal)
    if (!ouvintes) {
      ouvintes = new Set()
      this.#canais.set(canal, ouvintes)
      const locais = ouvintes
      const sub = await this.#ligacaoSubscricoes()
      await sub.subscribe(`${this.prefixo}:${canal}`, (mensagem) => {
        for (const o of [...locais]) {
          try {
            o(mensagem)
          } catch (erro) {
            console.error('Erro num ouvinte do canal', canal, erro)
          }
        }
      })
    }
    ouvintes.add(envolto)
    const locais = ouvintes
    return async () => {
      locais.delete(envolto)
      if (locais.size > 0 || this.#canais.get(canal) !== locais) return
      this.#canais.delete(canal)
      // Depois de fechar, as ligações já não existem (subscrições caem com elas).
      if (this.#fechado) return
      const sub = await this.#ligacaoSubscricoes()
      await sub.unsubscribe(`${this.prefixo}:${canal}`)
    }
  }

  #ligacaoSubscricoes(): Promise<RedisClient> {
    this.#subscritor ??= this.cliente.duplicate()
    return this.#subscritor
  }

  async fechar(): Promise<void> {
    this.#fechado = true
    if (this.#subscritor) (await this.#subscritor).close()
  }
}

export class ContadoresRedis implements Contadores {
  constructor(
    readonly cliente: RedisClient,
    readonly prefixo: string,
  ) {}

  async incrementar(chave: string, janelaMs: number): Promise<number> {
    return Number(
      await avaliar(this.cliente, LUA_INCREMENTAR, `${this.prefixo}:${chave}`, janelaMs),
    )
  }
}

export class PresencasRedis implements Presencas {
  constructor(
    readonly cliente: RedisClient,
    readonly prefixo: string,
    /** Se uma instância morrer sem desligar, a presença desaparece ao fim disto. */
    readonly ttlMs = 24 * 60 * 60 * 1000,
  ) {}

  async alterar(grupo: string, membro: string, delta: number): Promise<void> {
    await avaliar(this.cliente, LUA_PRESENCA, `${this.prefixo}:${grupo}`, membro, delta, this.ttlMs)
  }

  async ligados(grupo: string): Promise<Set<string>> {
    const membros = (await this.cliente.send('HKEYS', [`${this.prefixo}:${grupo}`])) as string[]
    return new Set(membros)
  }

  async apagar(grupo: string): Promise<void> {
    await this.cliente.del(`${this.prefixo}:${grupo}`)
  }
}

export interface OpcoesRedis {
  url: string
  /** Prefixo de todas as chaves (permite partilhar um Redis entre ambientes). */
  prefixo?: string
  /** Expiração de salas e partidas sem atividade. */
  inatividadeMs: number
}

export async function armazenamentoRedis(opcoes: OpcoesRedis): Promise<Armazenamento> {
  const cliente = new RedisClient(opcoes.url)
  await cliente.connect()
  const p = opcoes.prefixo ?? 'burrinho'
  const barramento = new BarramentoRedis(cliente, `${p}:canal`)
  return {
    partidas: new ColecaoRedis(cliente, `${p}:partida`, opcoes.inatividadeMs),
    salas: new ColecaoRedis(cliente, `${p}:sala`, opcoes.inatividadeMs),
    presencas: new PresencasRedis(cliente, `${p}:presenca`),
    barramento,
    contadores: new ContadoresRedis(cliente, `${p}:taxa`),
    fechar: async () => {
      await barramento.fechar()
      cliente.close()
    },
  }
}
