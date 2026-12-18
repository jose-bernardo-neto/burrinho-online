/** Textos da interface (pt-PT) derivados do estado do jogo. */

import type {
  CodigoErroProtocolo,
  ErroConfiguracao,
  ErroSala,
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

/** Escolhe um elemento de forma estável a partir de uma semente (ex.: o `seq`). */
export function escolherFrase<T>(lista: readonly T[], semente: number): T {
  const i = Math.abs(Math.imul(semente + 1, 2654435761)) % lista.length
  return lista[i] as T
}

/** Como se fala de uma palavra de cada tema ("nenhum país", "essa fruta"). */
const NOMES_TEMA: Record<string, { nenhum: string; esse: string }> = {
  paises: { nenhum: 'nenhum país', esse: 'Esse país' },
  animais: { nenhum: 'nenhum animal', esse: 'Esse animal' },
  frutas: { nenhum: 'nenhuma fruta', esse: 'Essa fruta' },
}

/** Frases para quando a palavra não existe no tema. */
function fraseNaoExiste(palavra: string, tema: Tema, semente: number): string {
  const n = NOMES_TEMA[tema.slug] ?? { nenhum: `nada em ${tema.nome}`, esse: 'Isso' }
  return escolherFrase(
    [
      `Seu burlador, não existe ${n.nenhum} ${palavra}!`,
      `${n.esse} ${palavra} aprendeste aonde, mano?`,
    ],
    semente,
  )
}

/** Provocações rápidas quando alguém leva uma letra. */
export const PROVOCACOES = [
  'Ewwee!',
  'Vai se borrar!',
  'Ewwee, mano!',
  'Tás a ficar burro!',
  'Ai, ai, ai…',
] as const

/** Frases para quem completa BURRINHO. */
export const FRASES_ELIMINACAO = [
  'Perdeste!',
  'Caíste!',
  'Se borraste!',
  'Tiraste zero!',
  'Assim estás bem quente!',
  'Vai mbora dormir!',
  'Epha, quem pausa não se borra e você não pausou.',
  'Teimoso sofre!',
] as const

export interface Tema {
  slug: string
  nome: string
}

export function descreverResultado(
  r: Resultado,
  jogadores: Jogador[],
  tema: Tema,
  semente: number,
): Descricao {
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
            ? `${mesa} já foi usada nesta partida, mano.`
            : fraseNaoExiste(mostrarMesa(r.mesa), tema, semente),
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
        titulo: 'Não estava a mentir!',
        detalhe: `${nome(r.interrogado)} tinha mesmo ${r.palavra.toUpperCase()}. ${nome(r.interrogador)} desconfiou mal.`,
        tom: 'mau',
      }
    case 'INTERROGACAO_INVALIDA': {
      const resposta = `"${r.resposta ?? ''}"`
      const detalhe = {
        NAO_COMECA_COM_MESA: `${resposta} não começa por ${mesa}.`,
        NAO_EXISTE: fraseNaoExiste((r.resposta ?? '').toUpperCase(), tema, semente),
        JA_USADA: `${resposta} já foi usada nesta partida.`,
        TEMPO_ESGOTADO: `${nome(r.interrogado)} não respondeu a tempo.`,
      }[r.motivo]
      return { titulo: 'Apanhado a mentir!', detalhe, tom: 'mau' }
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
  NAO_E_A_TUA_VEZ: 'Calma, não é a tua vez.',
  DEMASIADAS_MENSAGENS: 'Devagar! Estás a carregar depressa demais.',
}

export const ERROS_SALA: Record<ErroSala, string> = {
  SEM_SESSAO: 'Tens de entrar primeiro.',
  CONTA_NECESSARIA: 'Para criar uma sala precisas de uma conta.',
  SALA_INEXISTENTE: 'Essa sala não existe (ou já fechou).',
  SALA_CHEIA: 'A sala está cheia (máximo 8).',
  SALA_EM_JOGO: 'A partida desta sala já começou.',
  INICIAIS_INVALIDAS: 'As iniciais têm de ter 2 ou 3 letras (A–Z).',
  INICIAIS_REPETIDAS: 'Já há alguém com essas iniciais nesta sala.',
  NAO_E_ANFITRIAO: 'Só o anfitrião pode fazer isso.',
  NAO_ESTA_NA_SALA: 'Não estás nesta sala.',
  JOGADORES_INSUFICIENTES: 'São precisos pelo menos 2 jogadores.',
  SALAS_EXCESSIVAS: 'Já tens 3 salas abertas. Fecha uma antes de criar outra.',
  REGRAS_INVALIDAS: 'As regras da sala não são válidas.',
}
