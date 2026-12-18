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

/** Coleção em memória. Copia os dados (JSON) para se comportar como o Redis. */
export class ColecaoMemoria<T> implements ColecaoVersionada<T> {
  readonly #registos = new Map<
    string,
    { json: string; versao: number; atividade: number; dono: string | null }
  >()

  async obter(id: string): Promise<Registo<T> | null> {
    const r = this.#registos.get(id)
    if (!r) return null
    return {
      dados: JSON.parse(r.json) as T,
      versao: r.versao,
      atividade: r.atividade,
      dono: r.dono,
    }
  }

  async guardar(id: string, dados: T, opcoes: OpcoesGuardar): Promise<number | null> {
    const atual = this.#registos.get(id)
    if ((atual?.versao ?? 0) !== opcoes.versaoEsperada) return null
    const versao = opcoes.versaoEsperada + 1
    this.#registos.set(id, {
      json: JSON.stringify(dados),
      versao,
      atividade: opcoes.atividade,
      dono: opcoes.dono === undefined ? (atual?.dono ?? null) : opcoes.dono,
    })
    return versao
  }

  async tocar(id: string, atividade: number): Promise<void> {
    const r = this.#registos.get(id)
    if (r) r.atividade = atividade
  }

  async apagar(id: string): Promise<void> {
    this.#registos.delete(id)
  }

  async ids(): Promise<string[]> {
    return [...this.#registos.keys()]
  }

  async idsDoDono(dono: string): Promise<string[]> {
    return [...this.#registos].filter(([, r]) => r.dono === dono).map(([id]) => id)
  }
}

/** Barramento numa só instância: entrega logo, a quem estiver subscrito. */
export class BarramentoMemoria implements Barramento {
  readonly #canais = new Map<string, Set<OuvinteCanal>>()

  async publicar(canal: string, mensagem: string): Promise<void> {
    const ouvintes = this.#canais.get(canal)
    if (!ouvintes) return
    for (const ouvinte of [...ouvintes]) {
      try {
        ouvinte(mensagem)
      } catch (erro) {
        console.error('Erro num ouvinte do canal', canal, erro)
      }
    }
  }

  async subscrever(canal: string, ouvinte: OuvinteCanal): Promise<() => Promise<void>> {
    let ouvintes = this.#canais.get(canal)
    if (!ouvintes) {
      ouvintes = new Set()
      this.#canais.set(canal, ouvintes)
    }
    // Um invólucro por subscrição: o mesmo ouvinte pode subscrever duas vezes.
    const envolto: OuvinteCanal = (m) => ouvinte(m)
    ouvintes.add(envolto)
    return async () => {
      ouvintes.delete(envolto)
      if (ouvintes.size === 0) this.#canais.delete(canal)
    }
  }
}

export class ContadoresMemoria implements Contadores {
  readonly #contagens = new Map<string, { fim: number; n: number }>()

  constructor(readonly agora: () => number = Date.now) {}

  async incrementar(chave: string, janelaMs: number): Promise<number> {
    const t = this.agora()
    const atual = this.#contagens.get(chave)
    if (!atual || t >= atual.fim) {
      if (this.#contagens.size > 50_000) this.#limpar(t)
      this.#contagens.set(chave, { fim: t + janelaMs, n: 1 })
      return 1
    }
    atual.n++
    return atual.n
  }

  #limpar(t: number) {
    for (const [chave, c] of this.#contagens) if (t >= c.fim) this.#contagens.delete(chave)
  }
}

export class PresencasMemoria implements Presencas {
  readonly #grupos = new Map<string, Map<string, number>>()

  async alterar(grupo: string, membro: string, delta: number): Promise<void> {
    let membros = this.#grupos.get(grupo)
    if (!membros) {
      membros = new Map()
      this.#grupos.set(grupo, membros)
    }
    const n = (membros.get(membro) ?? 0) + delta
    if (n > 0) membros.set(membro, n)
    else membros.delete(membro)
    if (membros.size === 0) this.#grupos.delete(grupo)
  }

  async ligados(grupo: string): Promise<Set<string>> {
    return new Set(this.#grupos.get(grupo)?.keys())
  }

  async apagar(grupo: string): Promise<void> {
    this.#grupos.delete(grupo)
  }
}

export function armazenamentoMemoria(): Armazenamento {
  return {
    partidas: new ColecaoMemoria(),
    salas: new ColecaoMemoria(),
    presencas: new PresencasMemoria(),
    barramento: new BarramentoMemoria(),
    contadores: new ContadoresMemoria(),
    fechar: async () => {},
  }
}
