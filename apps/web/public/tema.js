// Aplica o tema visual guardado antes de o React arrancar (evita um flash do tema padrão).
// Ficheiro à parte (e não <script> inline) por causa da Content-Security-Policy.
// O <html> já vem com data-tema="oceano" (o padrão); aqui só se troca se houver outro guardado.
;(() => {
  const BARRA = { oceano: '#f1f5fb', arcada: '#060607', minimal: '#000000' }
  try {
    const tema = localStorage.getItem('burrinho:tema-visual')
    if (tema === 'arcada' || tema === 'oceano' || tema === 'minimal') {
      document.documentElement.dataset.tema = tema
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', BARRA[tema])
    }
  } catch {
    // Sem localStorage: fica o tema padrão.
  }
})()
