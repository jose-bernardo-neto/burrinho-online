import { stat } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { Elysia } from 'elysia'

async function eFicheiro(caminho: string): Promise<boolean> {
  try {
    return (await stat(caminho)).isFile()
  } catch {
    return false
  }
}

/**
 * Serve o build da SPA. Caminhos que não correspondem a um ficheiro devolvem
 * o index.html (rotas do cliente). Pedidos a /api/* nunca caem aqui.
 */
export function rotasEstaticas(pasta: string) {
  const raiz = resolve(pasta)
  const indice = join(raiz, 'index.html')

  return new Elysia().get('/*', async ({ params, set, status }) => {
    let relativo: string
    try {
      relativo = decodeURIComponent(params['*'] ?? '')
    } catch {
      return status(400)
    }
    if (relativo === 'api' || relativo.startsWith('api/')) return status(404)

    const caminho = resolve(raiz, relativo)
    if (caminho.startsWith(raiz + sep) && (await eFicheiro(caminho))) {
      // Os ficheiros de /assets têm hash no nome: podem ficar em cache para sempre.
      if (relativo.startsWith('assets/')) {
        set.headers['cache-control'] = 'public, max-age=31536000, immutable'
      }
      return Bun.file(caminho)
    }

    set.headers['cache-control'] = 'no-cache'
    return Bun.file(indice)
  })
}
