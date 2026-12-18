import '@fontsource/bungee/400.css'
import '@fontsource/chakra-petch/400.css'
import '@fontsource/chakra-petch/500.css'
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import '@fontsource-variable/plus-jakarta-sans/index.css'
import '@fontsource-variable/caveat/index.css'
import '@fontsource-variable/geist/index.css'
import '@fontsource-variable/geist-mono/index.css'
import '@fortawesome/fontawesome-svg-core/styles.css'
import { config as configFontAwesome } from '@fortawesome/fontawesome-svg-core'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import './index.css'
import { registarServiceWorker } from './lib/pwa.ts'

// O CSS do Font Awesome é importado acima (evita injeção em tempo de execução).
configFontAwesome.autoAddCss = false

registarServiceWorker()

const raiz = document.getElementById('root')
if (!raiz) throw new Error('Elemento #root não encontrado')

createRoot(raiz).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
