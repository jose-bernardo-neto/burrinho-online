import { stat } from 'node:fs/promises'
import { join, resolve, sep } from 'node:path'
import { Elysia } from 'elysia'
import { personalizarIndice } from './metadados.ts'

/** Ficheiros da PWA que nunca podem ficar presos numa cache HTTP. */
const SEMPRE_FRESCOS = new Set(['sw.js', 'manifest.webmanifest', 'tema.js', 'offline.html'])

async function eFicheiro(caminho: string): Promise<boolean> {
  try {
    return (await stat(caminho)).isFile()
  } catch {
    return false
  }
}

/**
 * Serve o build da SPA. Caminhos que não correspondem a um ficheiro devolvem
 * o index.html (rotas do cliente), com os metadados de partilha completados
 * para `urlPublica`. Pedidos a /api/* nunca caem aqui.
 */
export function rotasEstaticas(pasta: string, urlPublica: string) {
  const raiz = resolve(pasta)
  const indice = join(raiz, 'index.html')
  // O build não muda com o servidor a correr: lê-se uma vez.
  let html: Promise<string> | null = null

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
      } else if (SEMPRE_FRESCOS.has(relativo)) {
        // O browser tem de ver logo um service worker ou manifest novos.
        set.headers['cache-control'] = 'no-cache'
      }
      if (relativo.endsWith('.webmanifest')) {
        set.headers['content-type'] = 'application/manifest+json; charset=utf-8'
      }
      return Bun.file(caminho)
    }

    html ??= Bun.file(indice).text()
    set.headers['cache-control'] = 'no-cache'
    set.headers['content-type'] = 'text/html; charset=utf-8'
    return personalizarIndice(await html, urlPublica, relativo)
  })
}
