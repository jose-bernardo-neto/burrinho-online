import { dobrar, formaExata } from './normalizar.ts'

/**
 * Uma entrada do dicionário de um tema. Pode ter várias grafias
 * (ex.: pt-PT e pt-BR); a primeira é a principal, mostrada na interface.
 * Grafias da mesma entrada contam como a mesma palavra para a regra de repetição.
 */
export interface EntradaDicionario {
  id: string
  grafias: [string, ...string[]]
}

export interface IndiceDicionario {
  /** Procura a entrada cuja grafia corresponde exatamente à mesa (usado no fecho). */
  procurarPorMesa(mesa: string, exigirAcentos: boolean): EntradaDicionario | null
  /** Procura a entrada correspondente a uma resposta digitada (usado na interrogação). */
  procurarPorResposta(resposta: string, exigirAcentos: boolean): EntradaDicionario | null
}

export function criarIndice(entradas: readonly EntradaDicionario[]): IndiceDicionario {
  const semAcentos = new Map<string, EntradaDicionario>()
  const comCedilha = new Map<string, EntradaDicionario>()
  const exata = new Map<string, EntradaDicionario>()

  const registar = (
    mapa: Map<string, EntradaDicionario>,
    chave: string,
    entrada: EntradaDicionario,
  ) => {
    // Em caso de colisão entre entradas diferentes, a primeira ganha.
    if (!mapa.has(chave)) mapa.set(chave, entrada)
  }

  for (const entrada of entradas) {
    for (const grafia of entrada.grafias) {
      registar(semAcentos, dobrar(grafia, false), entrada)
      registar(comCedilha, dobrar(grafia, true), entrada)
      registar(exata, formaExata(grafia), entrada)
    }
  }

  return {
    procurarPorMesa(mesa, exigirAcentos) {
      const mapa = exigirAcentos ? comCedilha : semAcentos
      return mapa.get(dobrar(mesa, exigirAcentos)) ?? null
    },
    procurarPorResposta(resposta, exigirAcentos) {
      if (exigirAcentos) return exata.get(formaExata(resposta)) ?? null
      return semAcentos.get(dobrar(resposta, false)) ?? null
    },
  }
}
