import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { criarApp } from './app.ts'
import { abrirBase } from './db/ligacao.ts'
import { carregarTemas } from './dicionario/carregar.ts'
import { SEEDS } from './dicionario/seeds.ts'
import { sincronizarSeeds } from './dicionario/sincronizar.ts'
import { GestorPartidas } from './partidas/gestor.ts'

const LIMPEZA_INTERVALO_MS = 10 * 60 * 1000

const porta = Number(process.env.PORT ?? 3000)
const caminhoBase = process.env.DATABASE_PATH ?? 'data/burrinho.db'
const pastaEstaticos = resolve(process.env.STATIC_DIR ?? join(import.meta.dir, '../../web/dist'))

const db = abrirBase(caminhoBase)

const relatorio = sincronizarSeeds(db, SEEDS)
for (const { slug, acao } of relatorio.temas) console.log(`Tema "${slug}": ${acao}`)
for (const slug of relatorio.removidos) console.log(`Tema "${slug}": removido (sem seed)`)

const temas = carregarTemas(db)
for (const tema of temas.values()) console.log(`${tema.nome}: ${tema.totalEntradas} entradas`)

const gestor = new GestorPartidas({ temas })
const limpeza = setInterval(() => {
  const removidas = gestor.limparInativas()
  if (removidas.length > 0) console.log(`${removidas.length} partida(s) inativa(s) removida(s)`)
}, LIMPEZA_INTERVALO_MS)

const temEstaticos = existsSync(join(pastaEstaticos, 'index.html'))
if (!temEstaticos) console.log(`Sem build da SPA em ${pastaEstaticos}: só API e WebSocket.`)

const app = criarApp({ temas, gestor, pastaEstaticos: temEstaticos ? pastaEstaticos : null })
app.listen(porta)
console.log(`Burrinho Online a correr em http://localhost:${app.server?.port}`)

// Num contentor o processo é o PID 1, que ignora SIGTERM/SIGINT sem handler.
for (const sinal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sinal, () => {
    console.log(`${sinal} recebido: a encerrar.`)
    clearInterval(limpeza)
    gestor.encerrar()
    void app.stop().finally(() => process.exit(0))
  })
}
