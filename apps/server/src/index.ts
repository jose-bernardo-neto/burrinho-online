import { criarApp } from './app.ts'
import { abrirBase } from './db/ligacao.ts'
import { carregarTemas } from './dicionario/carregar.ts'
import { SEEDS } from './dicionario/seeds.ts'
import { sincronizarSeeds } from './dicionario/sincronizar.ts'

const porta = Number(process.env.PORT ?? 3000)
const caminhoBase = process.env.DATABASE_PATH ?? 'data/burrinho.db'

const db = abrirBase(caminhoBase)

const relatorio = sincronizarSeeds(db, SEEDS)
for (const { slug, acao } of relatorio.temas) console.log(`Tema "${slug}": ${acao}`)
for (const slug of relatorio.removidos) console.log(`Tema "${slug}": removido (sem seed)`)

const temas = carregarTemas(db)
for (const tema of temas.values()) console.log(`${tema.nome}: ${tema.totalEntradas} entradas`)

const app = criarApp({ temas }).listen(porta)
console.log(`Burrinho Online a correr em http://localhost:${app.server?.port}`)
