/**
 * Metadados de partilha (Open Graph) do index.html. Os crawlers do WhatsApp,
 * Telegram e redes sociais não correm JavaScript e precisam de URLs absolutos,
 * por isso o servidor completa-os e, nos links de convite, troca o texto.
 */

const CONVITE = /^s\/([A-Z2-9]{6})$/

const escapar = (texto: string) =>
  texto
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')

function trocarMeta(html: string, chave: string, valor: string): string {
  const padrao = new RegExp(`(<meta\\s+(?:property|name)="${chave}"\\s+content=")[^"]*(")`)
  return html.replace(padrao, (_, antes: string, depois: string) => antes + escapar(valor) + depois)
}

/**
 * @param urlPublica URL pública da aplicação (BETTER_AUTH_URL), sem barra final.
 * @param caminho caminho do pedido sem a barra inicial (ex.: "s/ABC234").
 */
export function personalizarIndice(html: string, urlPublica: string, caminho: string): string {
  const base = urlPublica.replace(/\/+$/, '')
  const codigo = CONVITE.exec(caminho)?.[1]
  let r = trocarMeta(html, 'og:image', `${base}/partilha.jpg`)
  r = trocarMeta(r, 'og:url', codigo ? `${base}/s/${codigo}` : `${base}/`)
  if (!codigo) return r

  const titulo = 'Foste convidado para jogar Burrinho'
  const descricao = `Entra na sala ${codigo} e joga com os teus amigos, cada um no seu telemóvel. Não precisa de conta.`
  r = trocarMeta(r, 'og:title', titulo)
  r = trocarMeta(r, 'og:description', descricao)
  r = trocarMeta(r, 'description', descricao)
  return r.replace(
    /<title>[^<]*<\/title>/,
    `<title>${escapar(`${titulo} · Burrinho Online`)}</title>`,
  )
}
