import {
  type CodigoErroProtocolo,
  type EstadoPartida,
  jogadorPodeAgir,
  type MensagemServidor,
} from '@burrinho/shared'
import { Elysia } from 'elysia'
import { type Auth, type Utilizador, utilizadorDoPedido } from '../auth/auth.ts'
import type { Relogio } from '../partidas/agendador.ts'
import type { GestorPartidas } from '../partidas/gestor.ts'
import type { GestorSalas } from '../salas/gestor-salas.ts'
import { lerMensagemCliente, paraAcao } from './mensagens.ts'

/** Tamanho máximo de uma mensagem do cliente (bytes). */
const MAX_MENSAGEM = 2048
/** Mensagens por segundo antes de começar a recusar; acima do teto, a ligação fecha. */
const LIMITE_POR_SEGUNDO = 20
const TETO_POR_SEGUNDO = 100

interface Ligacao {
  /** Mensagens desta ligação tratadas uma a uma, pela ordem de chegada. */
  fila: Promise<void>
  /** Último `seq` enviado por partida: um aviso atrasado nunca recua o cliente. */
  ultimoSeq: Map<string, number>
  contador: { janela: number; total: number }
  modo:
    | { tipo: 'nenhum' }
    | { tipo: 'local'; partidaId: string }
    | { tipo: 'sala'; codigo: string; utilizadorId: string; partidaId: string | null }
  cancelar: () => Promise<void> | void
  fechada: boolean
}

export interface DependenciasWs {
  partidas: GestorPartidas
  salas: GestorSalas
  auth: Auth
  relogio: Relogio
  /** Origens aceites no upgrade (proteção contra cross-site WebSocket hijacking). */
  origens: string[]
}

/**
 * WebSocket em /ws, com dois modos:
 * - local (pass-and-play): `entrar { partidaId, token }`, o token dá controlo total;
 * - sala (online): `sala { codigo }`, a sessão vem do cookie e cada jogador só faz
 *   o que lhe cabe (`jogadorPodeAgir`).
 */
export function rotasWs({ partidas, salas, auth, relogio, origens }: DependenciasWs) {
  const ligacoes = new Map<string, Ligacao>()

  const ligacaoDe = (wsId: string): Ligacao => {
    let l = ligacoes.get(wsId)
    if (!l) {
      l = {
        fila: Promise.resolve(),
        ultimoSeq: new Map(),
        contador: { janela: 0, total: 0 },
        modo: { tipo: 'nenhum' },
        cancelar: () => {},
        fechada: false,
      }
      ligacoes.set(wsId, l)
    }
    return l
  }

  const largar = async (l: Ligacao) => {
    const cancelar = l.cancelar
    l.cancelar = () => {}
    l.modo = { tipo: 'nenhum' }
    await cancelar()
  }

  /** Conta a mensagem; devolve 'ok', 'recusar' ou 'fechar'. */
  const contar = (l: Ligacao): 'ok' | 'recusar' | 'fechar' => {
    const janela = Math.floor(relogio() / 1000)
    if (l.contador.janela !== janela) {
      l.contador = { janela, total: 1 }
      return 'ok'
    }
    l.contador.total++
    if (l.contador.total > TETO_POR_SEGUNDO) return 'fechar'
    return l.contador.total > LIMITE_POR_SEGUNDO ? 'recusar' : 'ok'
  }

  const estadoMsg = (partidaId: string, partida: EstadoPartida, eu?: number | null) =>
    ({
      t: 'estado',
      agoraServidor: relogio(),
      partidaId,
      partida,
      ...(eu !== undefined && { eu }),
    }) satisfies MensagemServidor

  return new Elysia()
    .resolve(async ({ request }) => ({
      utilizador: await utilizadorDoPedido(auth, request.headers),
    }))
    .ws('/ws', {
      maxPayloadLength: MAX_MENSAGEM,
      idleTimeout: 120,
      beforeHandle({ request, status }) {
        const origem = request.headers.get('origin')
        // Browsers enviam sempre Origin; clientes sem Origin (scripts, testes) não levam
        // cookies de terceiros, por isso não há risco de sequestro da sessão.
        if (origem && !origens.includes(origem)) return status(403, 'Origem não permitida')
      },
      // Atenção: o Elysia envia ao cliente o que este handler devolver, por isso
      // ele não devolve nada e as respostas saem só por `ws.send`.
      message(ws, dado) {
        const l = ligacaoDe(ws.id)
        const utilizador: Utilizador | null = ws.data.utilizador

        const enviar = (m: MensagemServidor) => {
          if (l.fechada) return
          if (m.t === 'estado') {
            const anterior = l.ultimoSeq.get(m.partidaId) ?? -1
            if (m.partida.seq <= anterior) return
            l.ultimoSeq.set(m.partidaId, m.partida.seq)
          }
          ws.send(JSON.stringify(m))
        }
        const erro = (codigo: CodigoErroProtocolo): MensagemServidor => ({ t: 'erro', codigo })

        // O limite conta já (não espera pela fila), para travar inundações.
        const limite = contar(l)
        if (limite === 'fechar') {
          ws.close(1008, 'Demasiadas mensagens')
          return
        }
        if (limite === 'recusar') {
          enviar(erro('DEMASIADAS_MENSAGENS'))
          return
        }

        const tratar = async (): Promise<MensagemServidor | null> => {
          const msg = lerMensagemCliente(dado)
          if (!msg) return erro('MENSAGEM_INVALIDA')

          // ── Modo local ──
          if (msg.t === 'entrar') {
            const acesso = await partidas.aceder(msg.partidaId, msg.token)
            if (!acesso.ok) return erro(acesso.erro)

            await largar(l)
            const cancelar = await partidas.subscrever(msg.partidaId, (e) =>
              enviar(estadoMsg(msg.partidaId, e)),
            )
            const estado = await partidas.estado(msg.partidaId)
            if (!cancelar || !estado) {
              cancelar?.()
              return erro('PARTIDA_INEXISTENTE')
            }
            l.modo = { tipo: 'local', partidaId: msg.partidaId }
            l.cancelar = cancelar
            return estadoMsg(msg.partidaId, estado)
          }

          // ── Modo sala ──
          if (msg.t === 'sala') {
            if (!utilizador) return erro('SEM_SESSAO')
            const vista = await salas.ver(msg.codigo, utilizador.id)
            if (!vista.ok) return erro('SALA_INEXISTENTE')
            if (vista.eu === null) return erro('NAO_ESTA_NA_SALA')

            await largar(l)
            const codigo = vista.sala.codigo
            const modo = {
              tipo: 'sala' as const,
              codigo,
              utilizadorId: utilizador.id,
              partidaId: null as string | null,
            }
            l.modo = modo

            let cancelarPartida: (() => void) | null = null
            /** Subscreve a partida quando a sala começa; envia o estado atual. */
            const seguirPartida = async (partidaId: string, eu: number) => {
              if (modo.partidaId === partidaId) return
              modo.partidaId = partidaId
              cancelarPartida = await partidas.subscrever(partidaId, (e) =>
                enviar(estadoMsg(partidaId, e, eu)),
              )
              const estado = await partidas.estado(partidaId)
              if (estado) enviar(estadoMsg(partidaId, estado, eu))
            }
            // Os avisos da sala podem chegar em rajada: trata um de cada vez.
            let avisos = Promise.resolve()
            const enviarSala = () => {
              avisos = avisos.then(async () => {
                const v = await salas.ver(codigo, utilizador.id)
                if (!v.ok) {
                  enviar(erro('SALA_INEXISTENTE'))
                  return
                }
                enviar({ t: 'sala', sala: v.sala, eu: v.eu })
                if (v.eu !== null && v.sala.partidaId) await seguirPartida(v.sala.partidaId, v.eu)
              })
              return avisos
            }

            const cancelarSala = await salas.subscrever(codigo, () => void enviarSala())
            const desligar = await salas.ligar(codigo, utilizador.id)
            l.cancelar = async () => {
              await cancelarSala?.()
              cancelarPartida?.()
              await desligar()
            }
            await enviarSala()
            return null
          }

          // ── Ações de jogo ──
          const modo = l.modo
          if (modo.tipo === 'nenhum') return erro('NAO_ENTROU')
          const acao = paraAcao(msg)

          if (modo.tipo === 'local') {
            const r = await partidas.executar(modo.partidaId, acao)
            return r.ok ? null : erro(r.erro)
          }

          const partidaId = await salas.partidaDe(modo.codigo)
          if (!partidaId) return erro('NAO_ENTROU')
          const estado = await partidas.estado(partidaId)
          if (!estado) return erro('PARTIDA_INEXISTENTE')
          const eu = await salas.indice(modo.codigo, modo.utilizadorId)
          if (eu === null) return erro('NAO_ESTA_NA_SALA')
          if (acao.tipo !== 'TEMPO_ESGOTADO' && !jogadorPodeAgir(estado, eu, acao.tipo)) {
            return erro('NAO_E_A_TUA_VEZ')
          }
          // Em caso de sucesso, o novo estado chega a todos os ouvintes (incluindo este).
          const r = await partidas.executar(partidaId, acao)
          return r.ok ? null : erro(r.erro)
        }

        l.fila = l.fila
          .then(tratar)
          .then((resposta) => {
            if (resposta) enviar(resposta)
          })
          .catch((e) => {
            console.error('Erro ao tratar mensagem WS', e)
            enviar(erro('MENSAGEM_INVALIDA'))
          })
      },
      close(ws) {
        const l = ligacoes.get(ws.id)
        if (!l) return
        l.fechada = true
        ligacoes.delete(ws.id)
        // Espera que a mensagem em curso acabe antes de largar as subscrições.
        void l.fila.then(() => largar(l)).catch((e) => console.error('Erro ao fechar WS', e))
      },
    })
}
