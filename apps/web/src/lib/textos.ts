/** Textos da interface (pt-PT) derivados do estado do jogo. */

import type {
  CodigoErroProtocolo,
  ErroConfiguracao,
  Jogador,
  Penalizacao,
  Resultado,
} from '@burrinho/shared'

export type Tom = 'bom' | 'mau'

export interface Descricao {
  titulo: string
  detalhe: string
  tom: Tom
}

/** Mostra a mesa com o espaço visível (as peças tratam disto à parte). */
export const mostrarMesa = (mesa: string) => mesa.replaceAll(' ', '␣')

export function descreverResultado(r: Resultado, jogadores: Jogador[], tema: string): Descricao {
  const nome = (i: number) => jogadores[i]?.iniciais ?? '?'
  const mesa = `"${mostrarMesa(r.mesa)}"`

  switch (r.tipo) {
    case 'FECHO_VALIDO':
      return {
        titulo: 'Palavra fechada!',
        detalhe: `${nome(r.jogador)} fechou ${r.palavra.toUpperCase()}.`,
        tom: 'bom',
      }
    case 'FECHO_INVALIDO':
      return {
        titulo: 'Fecho falhado!',
        detalhe:
          r.motivo === 'JA_USADA'
            ? `${mesa} já foi usada nesta partida.`
            : `${mesa} não existe em ${tema}.`,
        tom: 'mau',
      }
    case 'TEMPO_JOGADA':
      return {
        titulo: 'Tempo esgotado!',
        detalhe: `${nome(r.jogador)} não jogou a tempo.`,
        tom: 'mau',
      }
    case 'INTERROGACAO_VALIDA':
      return {
        titulo: 'Não era bluff!',
        detalhe: `${nome(r.interrogado)} tinha mesmo ${r.palavra.toUpperCase()}. ${nome(r.interrogador)} desconfiou mal.`,
        tom: 'mau',
      }
    case 'INTERROGACAO_INVALIDA': {
      const resposta = `"${r.resposta ?? ''}"`
      const detalhe = {
        NAO_COMECA_COM_MESA: `${resposta} não começa por ${mesa}.`,
        NAO_EXISTE: `${resposta} não existe em ${tema}.`,
        JA_USADA: `${resposta} já foi usada nesta partida.`,
        TEMPO_ESGOTADO: `${nome(r.interrogado)} não respondeu a tempo.`,
      }[r.motivo]
      return { titulo: 'Apanhado no bluff!', detalhe, tom: 'mau' }
    }
  }
}

export function descreverPenalizacao(p: Penalizacao, jogadores: Jogador[]): string {
  const nome = jogadores[p.jogador]?.iniciais ?? '?'
  return p.eliminado
    ? `${nome} completou BURRINHO e está fora!`
    : `${nome} ganha a letra ${p.letra}.`
}

export const ERROS_CONFIGURACAO: Record<ErroConfiguracao | 'TEMA_INEXISTENTE', string> = {
  TEMA_VAZIO: 'Escolhe um tema.',
  TEMA_INEXISTENTE: 'Esse tema não existe.',
  JOGADORES_INSUFICIENTES: 'São precisos pelo menos 2 jogadores.',
  JOGADORES_EXCESSIVOS: 'No máximo 8 jogadores.',
  INICIAIS_INVALIDAS: 'As iniciais têm de ter 2 ou 3 letras (A–Z).',
  INICIAIS_REPETIDAS: 'Há iniciais repetidas.',
  TEMPO_JOGADA_INVALIDO: 'Tempo da jogada inválido.',
  TEMPO_INTERROGACAO_INVALIDO: 'Tempo da interrogação inválido.',
}

/** Mensagens para erros de ação; `null` = não vale a pena mostrar. */
export const ERROS_ACAO: Partial<Record<CodigoErroProtocolo, string>> = {
  PRAZO_ESGOTADO: 'O tempo já tinha acabado.',
  LETRA_INVALIDA: 'Essa tecla não é válida aqui.',
  SEPARADOR_INVALIDO: 'Espaço e hífen só depois de uma letra.',
  MESA_VAZIA: 'Não há nada para interrogar.',
  RESPOSTA_VAZIA: 'Escreve uma palavra.',
  MENSAGEM_INVALIDA: 'Pedido inválido.',
}
