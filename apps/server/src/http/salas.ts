import type { ErroSala, RespostaMinhasSalas, RespostaSala } from '@burrinho/shared'
import { Elysia, t } from 'elysia'
import { type Auth, utilizadorDoPedido } from '../auth/auth.ts'
import type { GestorSalas } from '../salas/gestor-salas.ts'

const ESTADO_POR_ERRO: Record<ErroSala, number> = {
  SEM_SESSAO: 401,
  CONTA_NECESSARIA: 403,
  NAO_E_ANFITRIAO: 403,
  SALA_INEXISTENTE: 404,
  NAO_ESTA_NA_SALA: 404,
  SALA_CHEIA: 409,
  SALA_EM_JOGO: 409,
  INICIAIS_REPETIDAS: 409,
  INICIAIS_INVALIDAS: 400,
  JOGADORES_INSUFICIENTES: 400,
  REGRAS_INVALIDAS: 400,
  SALAS_EXCESSIVAS: 429,
}

const corpoCriarSala = t.Object({
  tema: t.String({ maxLength: 64 }),
  exigirAcentos: t.Boolean(),
  tempoJogadaSeg: t.Number(),
  tempoInterrogacaoSeg: t.Nullable(t.Number()),
  iniciais: t.String({ maxLength: 8 }),
})
const corpoIniciais = t.Object({ iniciais: t.String({ maxLength: 8 }) })
const parametros = t.Object({ codigo: t.String({ maxLength: 16 }) })

/**
 * Salas online. Todas as mutações exigem sessão (cookie do Better Auth); criar
 * exige uma conta a sério, entrar aceita sessões anónimas (convidados).
 */
export function rotasSalas(salas: GestorSalas, auth: Auth) {
  return new Elysia({ prefix: '/api/salas' })
    .resolve(async ({ request }) => ({
      utilizador: await utilizadorDoPedido(auth, request.headers),
    }))
    .onAfterHandle(({ set }) => {
      set.headers['cache-control'] = 'no-store'
    })
    .post(
      '/',
      ({ body, utilizador, status }) => {
        if (!utilizador) return status(401, semSessao)
        return responder(salas.criar(utilizador, body), status, 201)
      },
      { body: corpoCriarSala },
    )
    .get('/minhas', async ({ utilizador, status }) => {
      if (!utilizador) return status(401, semSessao)
      const resposta: RespostaMinhasSalas = {
        ok: true,
        salas: await salas.minhas(utilizador.id),
        maximo: salas.maximoSalas,
      }
      return resposta
    })
    .post(
      '/:codigo/encerrar',
      async ({ params, utilizador, status }) => {
        if (!utilizador) return status(401, semSessao)
        const r = await salas.encerrar(params.codigo, utilizador.id)
        return r.ok ? r : status(ESTADO_POR_ERRO[r.erro], r)
      },
      { params: parametros },
    )
    .get(
      '/:codigo',
      ({ params, utilizador, status }) =>
        responder(salas.ver(params.codigo, utilizador?.id ?? null), status),
      { params: parametros },
    )
    .post(
      '/:codigo/entrar',
      ({ params, body, utilizador, status }) => {
        if (!utilizador) return status(401, semSessao)
        return responder(salas.entrar(params.codigo, utilizador, body.iniciais), status)
      },
      { params: parametros, body: corpoIniciais },
    )
    .post(
      '/:codigo/sair',
      ({ params, utilizador, status }) => {
        if (!utilizador) return status(401, semSessao)
        return responder(salas.sair(params.codigo, utilizador.id), status)
      },
      { params: parametros },
    )
    .post(
      '/:codigo/expulsar',
      ({ params, body, utilizador, status }) => {
        if (!utilizador) return status(401, semSessao)
        return responder(salas.expulsar(params.codigo, utilizador.id, body.iniciais), status)
      },
      { params: parametros, body: corpoIniciais },
    )
    .post(
      '/:codigo/iniciar',
      ({ params, utilizador, status }) => {
        if (!utilizador) return status(401, semSessao)
        return responder(salas.iniciar(params.codigo, utilizador.id), status)
      },
      { params: parametros },
    )
}

const semSessao = { ok: false, erro: 'SEM_SESSAO' } satisfies RespostaSala

// biome-ignore lint/suspicious/noExplicitAny: o tipo de `status` do Elysia varia por rota
async function responder(pendente: Promise<RespostaSala>, status: any, sucesso = 200) {
  const r = await pendente
  return r.ok ? status(sucesso, r) : status(ESTADO_POR_ERRO[r.erro], r)
}
