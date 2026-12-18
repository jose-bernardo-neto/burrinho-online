import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { criarApp } from './app.ts'
import { configAuthDoAmbiente, criarAuth } from './auth/auth.ts'
import { limparAnonimos } from './auth/limpeza.ts'
import { abrirBase } from './db/ligacao.ts'
import { carregarTemas } from './dicionario/carregar.ts'
import { SEEDS } from './dicionario/seeds.ts'
import { sincronizarSeeds } from './dicionario/sincronizar.ts'
import { configInfraDoAmbiente, montarInfra } from './infra/composicao.ts'
import { type DadosPartida, GestorPartidas, INATIVIDADE_MAX_MS } from './partidas/gestor.ts'
import type { ColecaoVersionada } from './portas/armazenamento.ts'
import { type DadosSala, GestorSalas } from './salas/gestor-salas.ts'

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

const configInfra = configInfraDoAmbiente(process.env)
const { armazenamento, email, caixaDev } = await montarInfra(configInfra, INATIVIDADE_MAX_MS)
console.log(
  `Estado ao vivo: ${configInfra.redisUrl ? 'Redis' : 'memória (uma instância)'} · ` +
    `email: ${configInfra.email.tipo === 'smtp' ? 'SMTP' : 'caixa em memória (/api/dev/emails)'}`,
)

const gestor = new GestorPartidas({
  temas,
  repositorio: armazenamento.partidas as ColecaoVersionada<DadosPartida>,
  barramento: armazenamento.barramento,
})
const salas = new GestorSalas({
  partidas: gestor,
  repositorio: armazenamento.salas as ColecaoVersionada<DadosSala>,
  presencas: armazenamento.presencas,
  barramento: armazenamento.barramento,
})
const configAuth = {
  ...configAuthDoAmbiente(process.env),
  aoLigarConta: (antigo: string, novo: string) => salas.transferirUtilizador(antigo, novo),
}
const auth = criarAuth(db, configAuth, { email, contadores: armazenamento.contadores })

const limpar = async () => {
  const fechadas = await salas.limparInativas()
  if (fechadas.length > 0) console.log(`${fechadas.length} sala(s) inativa(s) fechada(s)`)
  const removidas = await gestor.limparInativas()
  if (removidas.length > 0) console.log(`${removidas.length} partida(s) inativa(s) removida(s)`)
  const anonimos = limparAnonimos(db)
  if (anonimos > 0) console.log(`${anonimos} convidado(s) sem sessão apagado(s)`)
}
const limpeza = setInterval(() => {
  limpar().catch((e) => console.error('Erro na limpeza periódica', e))
}, LIMPEZA_INTERVALO_MS)

const temEstaticos = existsSync(join(pastaEstaticos, 'index.html'))
if (!temEstaticos) console.log(`Sem build da SPA em ${pastaEstaticos}: só API e WebSocket.`)

const app = criarApp({
  temas,
  gestor,
  salas,
  auth,
  configAuth,
  contadores: armazenamento.contadores,
  caixaDev,
  pastaEstaticos: temEstaticos ? pastaEstaticos : null,
})
app.listen(porta)
console.log(`Burrinho Online a correr em http://localhost:${app.server?.port}`)
const sociais = [configAuth.google && 'Google', configAuth.facebook && 'Facebook'].filter(Boolean)
console.log(`Login social: ${sociais.length > 0 ? sociais.join(', ') : 'nenhum configurado'}`)

// Num contentor o processo é o PID 1, que ignora SIGTERM/SIGINT sem handler.
for (const sinal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(sinal, () => {
    console.log(`${sinal} recebido: a encerrar.`)
    clearInterval(limpeza)
    gestor.encerrar()
    void app
      .stop(true)
      // Os fechos dos WebSockets ainda escrevem presenças: dá-lhes um momento.
      .then(() => new Promise((ok) => setTimeout(ok, 300)))
      .then(() => armazenamento.fechar())
      .finally(() => process.exit(0))
  })
}
