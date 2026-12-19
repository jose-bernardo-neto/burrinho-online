import type {
  ConfigPublica,
  Configuracao,
  ErroSala,
  PedidoCriarSala,
  RespostaCriarPartida,
  RespostaMinhasSalas,
  RespostaSala,
  TemaResumo,
} from '@burrinho/shared'

export async function obterTemas(): Promise<TemaResumo[]> {
  const r = await fetch('/api/temas')
  if (!r.ok) throw new Error(`Falha ao obter temas (${r.status})`)
  return (await r.json()) as TemaResumo[]
}

export async function criarPartida(config: Configuracao): Promise<RespostaCriarPartida> {
  const r = await fetch('/api/partidas', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(config),
  })
  if (r.status === 201 || r.status === 400) return (await r.json()) as RespostaCriarPartida
  throw new Error(`Falha ao criar a partida (${r.status})`)
}

export async function obterConfig(): Promise<ConfigPublica> {
  const r = await fetch('/api/config')
  if (!r.ok) return { sociais: [] }
  return (await r.json()) as ConfigPublica
}

// ── Salas online ─────────────────────────────────────────────────────────────

async function pedidoSala(metodo: 'GET' | 'POST', caminho: string, corpo?: unknown) {
  const r = await fetch(`/api/salas${caminho}`, {
    method: metodo,
    credentials: 'same-origin',
    headers: corpo === undefined ? undefined : { 'content-type': 'application/json' },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  })
  try {
    return (await r.json()) as RespostaSala
  } catch {
    throw new Error(`Falha no pedido (${r.status})`)
  }
}

export const criarSala = (pedido: PedidoCriarSala) => pedidoSala('POST', '', pedido)
export const verSala = (codigo: string) => pedidoSala('GET', `/${encodeURIComponent(codigo)}`)
export const entrarNaSala = (codigo: string, iniciais: string) =>
  pedidoSala('POST', `/${encodeURIComponent(codigo)}/entrar`, { iniciais })
export const sairDaSala = (codigo: string) =>
  pedidoSala('POST', `/${encodeURIComponent(codigo)}/sair`)
export const expulsarDaSala = (codigo: string, iniciais: string) =>
  pedidoSala('POST', `/${encodeURIComponent(codigo)}/expulsar`, { iniciais })
export const iniciarSala = (codigo: string) =>
  pedidoSala('POST', `/${encodeURIComponent(codigo)}/iniciar`)

export async function minhasSalas(): Promise<RespostaMinhasSalas> {
  const r = await fetch('/api/salas/minhas', { credentials: 'same-origin' })
  if (r.status === 401) return { ok: false, erro: 'SEM_SESSAO' }
  if (!r.ok) throw new Error(`Falha ao listar salas (${r.status})`)
  return (await r.json()) as RespostaMinhasSalas
}

export async function encerrarSala(codigo: string): Promise<{ ok: boolean; erro?: ErroSala }> {
  const r = await fetch(`/api/salas/${encodeURIComponent(codigo)}/encerrar`, {
    method: 'POST',
    credentials: 'same-origin',
  })
  return (await r.json()) as { ok: boolean; erro?: ErroSala }
}
