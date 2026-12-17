import type { Configuracao, RespostaCriarPartida, TemaResumo } from '@burrinho/shared'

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
