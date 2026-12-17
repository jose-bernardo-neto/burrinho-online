import type { CodigoErroProtocolo, EstadoPartida, MensagemServidor } from '@burrinho/shared'
import { Elysia } from 'elysia'
import type { Relogio } from '../partidas/agendador.ts'
import type { GestorPartidas } from '../partidas/gestor.ts'
import { lerMensagemCliente, paraAcao } from './mensagens.ts'

interface Ligacao {
  partidaId: string
  cancelar: () => void
}

/**
 * WebSocket em /ws. O cliente começa com `entrar { partidaId, token }`; a partir daí
 * recebe o snapshot completo a cada mudança e pode enviar ações de jogo.
 */
export function rotasWs(gestor: GestorPartidas, relogio: Relogio) {
  const ligacoes = new Map<string, Ligacao>()

  const sair = (wsId: string) => {
    ligacoes.get(wsId)?.cancelar()
    ligacoes.delete(wsId)
  }

  return new Elysia().ws('/ws', {
    // Atenção: o Elysia envia ao cliente o que este handler devolver, por isso
    // ele não devolve nada e as respostas saem só por `ws.send`.
    message(ws, dado) {
      const enviar = (m: MensagemServidor) => {
        ws.send(JSON.stringify(m))
      }
      const estadoPara =
        (partidaId: string) =>
        (partida: EstadoPartida): MensagemServidor => ({
          t: 'estado',
          agoraServidor: relogio(),
          partidaId,
          partida,
        })

      /** Trata a mensagem e devolve a resposta direta, se houver. */
      const tratar = (): MensagemServidor | null => {
        const erro = (codigo: CodigoErroProtocolo): MensagemServidor => ({ t: 'erro', codigo })

        const msg = lerMensagemCliente(dado)
        if (!msg) return erro('MENSAGEM_INVALIDA')

        if (msg.t === 'entrar') {
          const acesso = gestor.aceder(msg.partidaId, msg.token)
          if (!acesso.ok) return erro(acesso.erro)

          sair(ws.id)
          const snapshot = estadoPara(msg.partidaId)
          const cancelar = gestor.subscrever(msg.partidaId, (e) => enviar(snapshot(e)))
          const estado = gestor.estado(msg.partidaId)
          if (!cancelar || !estado) return erro('PARTIDA_INEXISTENTE')

          ligacoes.set(ws.id, { partidaId: msg.partidaId, cancelar })
          return snapshot(estado)
        }

        const ligacao = ligacoes.get(ws.id)
        if (!ligacao) return erro('NAO_ENTROU')

        // Em caso de sucesso, o novo estado chega a todos os ouvintes (incluindo este).
        const resultado = gestor.executar(ligacao.partidaId, paraAcao(msg))
        return resultado.ok ? null : erro(resultado.erro)
      }

      const resposta = tratar()
      if (resposta) enviar(resposta)
    },
    close(ws) {
      sair(ws.id)
    },
  })
}
