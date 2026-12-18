// Service worker do Burrinho Online.
//
// - Páginas: rede primeiro (o jogo precisa do servidor); sem rede, a página
//   guardada ou /offline.html.
// - /assets/*: têm hash no nome, por isso cache primeiro (nunca mudam).
// - Ícones, fontes e restantes ficheiros estáticos: cache e atualização em fundo.
// - /api e /ws nunca passam pela cache.
//
// Mudar VERSAO apaga as caches antigas na ativação.
const VERSAO = 'v1'
const CACHE_ESTATICOS = `burrinho-estaticos-${VERSAO}`
const CACHE_PAGINAS = `burrinho-paginas-${VERSAO}`
const ESSENCIAIS = [
  '/offline.html',
  '/manifest.webmanifest',
  '/tema.js',
  '/favicon-32.png',
  '/icone-192.png',
]

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE_ESTATICOS)
      .then((cache) => cache.addAll(ESSENCIAIS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) =>
        Promise.all(
          nomes
            .filter((n) => n.startsWith('burrinho-') && !n.endsWith(`-${VERSAO}`))
            .map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

async function pagina(pedido) {
  try {
    const resposta = await fetch(pedido)
    if (resposta.ok) {
      const copia = resposta.clone()
      caches.open(CACHE_PAGINAS).then((cache) => cache.put(pedido, copia))
    }
    return resposta
  } catch {
    const guardada = await caches.match(pedido)
    return guardada ?? (await caches.match('/offline.html')) ?? Response.error()
  }
}

async function cachePrimeiro(pedido) {
  const guardada = await caches.match(pedido)
  if (guardada) return guardada
  const resposta = await fetch(pedido)
  if (resposta.ok) {
    const copia = resposta.clone()
    caches.open(CACHE_ESTATICOS).then((cache) => cache.put(pedido, copia))
  }
  return resposta
}

async function atualizarEmFundo(pedido, evento) {
  const guardada = await caches.match(pedido)
  const rede = fetch(pedido).then((resposta) => {
    if (resposta.ok) {
      const copia = resposta.clone()
      caches.open(CACHE_ESTATICOS).then((cache) => cache.put(pedido, copia))
    }
    return resposta
  })
  if (guardada) {
    evento.waitUntil(rede.catch(() => null))
    return guardada
  }
  return rede
}

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request
  if (pedido.method !== 'GET') return
  const url = new URL(pedido.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname === '/ws') return

  if (pedido.mode === 'navigate') {
    evento.respondWith(pagina(pedido))
  } else if (url.pathname.startsWith('/assets/')) {
    evento.respondWith(cachePrimeiro(pedido))
  } else {
    evento.respondWith(atualizarEmFundo(pedido, evento))
  }
})
