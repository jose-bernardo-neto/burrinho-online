/**
 * Motor de regras do Burrinho. Funções puras: recebem estado + ação + contexto
 * e devolvem um estado novo (o estado de entrada nunca é alterado).
 * Regras descritas em PLANO.md, secção 3.
 */

import { dobrar, limparEspacos, validarLetra } from '../normalizar.ts'
import { normalizarConfiguracao, validarConfiguracao } from './configuracao.ts'
import {
  type Acao,
  BURRINHO,
  type CodigoErro,
  type Configuracao,
  type ContextoMotor,
  type EstadoPartida,
  MAX_PENALIZACOES,
  type MotivoRespostaInvalida,
  type Penalizacao,
  type Resultado,
  type ResultadoAcao,
  type ResultadoCriacao,
} from './tipos.ts'

// ── Consultas ────────────────────────────────────────────────────────────────

export function estaAtivo(estado: EstadoPartida, indice: number): boolean {
  const jogador = estado.jogadores[indice]
  return jogador !== undefined && jogador.penalizacoes < MAX_PENALIZACOES
}

export function indicesAtivos(estado: EstadoPartida): number[] {
  return estado.jogadores.flatMap((_, i) => (estaAtivo(estado, i) ? [i] : []))
}

/** Próximo jogador ativo depois de `indice`, na ordem de cadastro (circular). */
export function proximoAtivo(estado: EstadoPartida, indice: number): number {
  const total = estado.jogadores.length
  for (let passo = 1; passo <= total; passo++) {
    const candidato = (indice + passo) % total
    if (estaAtivo(estado, candidato)) return candidato
  }
  throw new Error('Nenhum jogador ativo')
}

/** Letras de BURRINHO já recebidas por um jogador (ex.: "BUR"). */
export function letrasRecebidas(penalizacoes: number): string {
  return BURRINHO.slice(0, penalizacoes)
}

// ── Criação ──────────────────────────────────────────────────────────────────

export function criarPartida(config: Configuracao, agora: number): ResultadoCriacao {
  const normalizada = normalizarConfiguracao(config)
  const erros = validarConfiguracao(normalizada)
  if (erros.length > 0) return { ok: false, erros }

  return {
    ok: true,
    estado: {
      config: normalizada,
      jogadores: normalizada.jogadores.map((iniciais) => ({ iniciais, penalizacoes: 0 })),
      fase: 'JOGADA',
      seq: 1,
      vez: 0,
      mesa: '',
      autorUltimaLetra: null,
      interrogacao: null,
      prazo: agora + normalizada.tempoJogadaSeg * 1000,
      usadas: [],
      resultado: null,
      proximoAComecar: null,
      vencedor: null,
    },
  }
}

// ── Aplicação de ações ───────────────────────────────────────────────────────

export function aplicar(estado: EstadoPartida, acao: Acao, ctx: ContextoMotor): ResultadoAcao {
  if (estado.fase === 'FIM') return falha('PARTIDA_TERMINADA')
  if (acao.seq !== estado.seq) return falha('SEQ_DESATUALIZADO')

  const e = structuredClone(estado)
  switch (acao.tipo) {
    case 'JOGAR_LETRA':
      return jogarLetra(e, acao.letra, acao.fechar, ctx)
    case 'INTERROGAR':
      return interrogar(e, ctx)
    case 'RESPONDER':
      return responder(e, acao.palavra, ctx)
    case 'TEMPO_ESGOTADO':
      return tempoEsgotado(e, ctx)
    case 'CONTINUAR':
      return continuar(e, ctx)
  }
}

function jogarLetra(
  e: EstadoPartida,
  letraBruta: string,
  fechar: boolean,
  ctx: ContextoMotor,
): ResultadoAcao {
  if (e.fase !== 'JOGADA') return falha('FASE_INVALIDA')
  if (prazoEsgotado(e, ctx)) return falha('PRAZO_ESGOTADO')

  const letra = letraBruta.toLocaleUpperCase('pt-PT')
  const erroLetra = validarLetra(e.mesa, letra, e.config.exigirAcentos)
  if (erroLetra) return falha(erroLetra)

  e.mesa += letra
  e.autorUltimaLetra = e.vez

  if (!fechar) {
    e.vez = proximoAtivo(e, e.vez)
    e.prazo = ctx.agora + e.config.tempoJogadaSeg * 1000
    e.seq++
    return sucesso(e)
  }

  const jogador = e.vez
  const entrada = ctx.dicionario.procurarPorMesa(e.mesa, e.config.exigirAcentos)
  const jaUsada = entrada !== null && foiUsada(e, entrada.id)

  if (entrada && !jaUsada) {
    const palavra = entrada.grafias[0]
    e.usadas.push({ entradaId: entrada.id, palavra, jogador })
    return terminarPalavra(
      e,
      { tipo: 'FECHO_VALIDO', jogador, mesa: e.mesa, palavra, penalizacao: null },
      jogador,
    )
  }

  const penalizacao = penalizar(e, jogador)
  return terminarPalavra(
    e,
    {
      tipo: 'FECHO_INVALIDO',
      jogador,
      mesa: e.mesa,
      motivo: jaUsada ? 'JA_USADA' : 'NAO_EXISTE',
      penalizacao,
    },
    proximoAtivoOuProprio(e, jogador),
  )
}

function interrogar(e: EstadoPartida, ctx: ContextoMotor): ResultadoAcao {
  if (e.fase !== 'JOGADA') return falha('FASE_INVALIDA')
  if (prazoEsgotado(e, ctx)) return falha('PRAZO_ESGOTADO')
  if (e.mesa === '' || e.autorUltimaLetra === null) return falha('MESA_VAZIA')

  e.fase = 'INTERROGACAO'
  e.interrogacao = { interrogador: e.vez, interrogado: e.autorUltimaLetra }
  e.prazo =
    e.config.tempoInterrogacaoSeg === null ? null : ctx.agora + e.config.tempoInterrogacaoSeg * 1000
  e.seq++
  return sucesso(e)
}

function responder(e: EstadoPartida, palavraBruta: string, ctx: ContextoMotor): ResultadoAcao {
  if (e.fase !== 'INTERROGACAO' || e.interrogacao === null) return falha('FASE_INVALIDA')
  if (prazoEsgotado(e, ctx)) return falha('PRAZO_ESGOTADO')

  const resposta = limparEspacos(palavraBruta)
  if (resposta === '') return falha('RESPOSTA_VAZIA')

  const { interrogador, interrogado } = e.interrogacao
  const { exigirAcentos } = e.config

  let motivo: MotivoRespostaInvalida | null = null
  const entrada = ctx.dicionario.procurarPorResposta(resposta, exigirAcentos)
  if (!dobrar(resposta, exigirAcentos).startsWith(e.mesa)) motivo = 'NAO_COMECA_COM_MESA'
  else if (entrada === null) motivo = 'NAO_EXISTE'
  else if (foiUsada(e, entrada.id)) motivo = 'JA_USADA'

  if (motivo !== null || entrada === null) {
    return terminarInterrogacaoInvalida(e, resposta, motivo ?? 'NAO_EXISTE')
  }

  const palavra = entrada.grafias[0]
  e.usadas.push({ entradaId: entrada.id, palavra, jogador: interrogado })
  const penalizacao = penalizar(e, interrogador)
  return terminarPalavra(
    e,
    {
      tipo: 'INTERROGACAO_VALIDA',
      interrogador,
      interrogado,
      mesa: e.mesa,
      resposta,
      palavra,
      penalizacao,
    },
    interrogador,
  )
}

function tempoEsgotado(e: EstadoPartida, ctx: ContextoMotor): ResultadoAcao {
  if (e.prazo === null) return falha('SEM_PRAZO')
  if (ctx.agora < e.prazo) return falha('PRAZO_NAO_ATINGIDO')

  if (e.fase === 'INTERROGACAO') return terminarInterrogacaoInvalida(e, null, 'TEMPO_ESGOTADO')
  if (e.fase !== 'JOGADA') return falha('FASE_INVALIDA')

  const jogador = e.vez
  const penalizacao = penalizar(e, jogador)
  return terminarPalavra(
    e,
    { tipo: 'TEMPO_JOGADA', jogador, mesa: e.mesa, penalizacao },
    proximoAtivoOuProprio(e, jogador),
  )
}

function continuar(e: EstadoPartida, ctx: ContextoMotor): ResultadoAcao {
  if (e.fase !== 'RESULTADO' || e.proximoAComecar === null) return falha('FASE_INVALIDA')

  e.fase = 'JOGADA'
  e.vez = e.proximoAComecar
  e.proximoAComecar = null
  e.resultado = null
  e.prazo = ctx.agora + e.config.tempoJogadaSeg * 1000
  e.seq++
  return sucesso(e)
}

// ── Auxiliares ───────────────────────────────────────────────────────────────

function terminarInterrogacaoInvalida(
  e: EstadoPartida,
  resposta: string | null,
  motivo: MotivoRespostaInvalida,
): ResultadoAcao {
  if (e.interrogacao === null) return falha('FASE_INVALIDA')
  const { interrogador, interrogado } = e.interrogacao
  const penalizacao = penalizar(e, interrogado)
  return terminarPalavra(
    e,
    {
      tipo: 'INTERROGACAO_INVALIDA',
      interrogador,
      interrogado,
      mesa: e.mesa,
      resposta,
      motivo,
      penalizacao,
    },
    interrogador,
  )
}

/**
 * Fecha a palavra em curso: regista o resultado, limpa a mesa e decide entre
 * RESULTADO (a partida continua) ou FIM (resta um jogador ativo).
 * `quemComeca` é ajustado para o próximo ativo caso tenha sido eliminado.
 */
function terminarPalavra(
  e: EstadoPartida,
  resultado: Resultado,
  quemComeca: number,
): ResultadoAcao {
  e.resultado = resultado
  e.mesa = ''
  e.autorUltimaLetra = null
  e.interrogacao = null
  e.prazo = null

  const ativos = indicesAtivos(e)
  if (ativos.length <= 1) {
    e.fase = 'FIM'
    e.vencedor = ativos[0] ?? null
    e.proximoAComecar = null
  } else {
    e.fase = 'RESULTADO'
    e.proximoAComecar = estaAtivo(e, quemComeca) ? quemComeca : proximoAtivo(e, quemComeca)
  }

  e.seq++
  return sucesso(e)
}

function penalizar(e: EstadoPartida, indice: number): Penalizacao {
  const jogador = e.jogadores[indice]
  if (!jogador) throw new Error(`Jogador inexistente: ${indice}`)
  jogador.penalizacoes++
  return {
    jogador: indice,
    letra: BURRINHO[jogador.penalizacoes - 1] ?? '',
    eliminado: jogador.penalizacoes >= MAX_PENALIZACOES,
  }
}

/** Próximo ativo depois de `indice`; se não houver outro, o próprio (a partida vai terminar). */
function proximoAtivoOuProprio(e: EstadoPartida, indice: number): number {
  return indicesAtivos(e).length > 0 ? proximoAtivo(e, indice) : indice
}

function foiUsada(e: EstadoPartida, entradaId: string): boolean {
  return e.usadas.some((u) => u.entradaId === entradaId)
}

function prazoEsgotado(e: EstadoPartida, ctx: ContextoMotor): boolean {
  return e.prazo !== null && ctx.agora >= e.prazo
}

function sucesso(estado: EstadoPartida): ResultadoAcao {
  return { ok: true, estado }
}

function falha(erro: CodigoErro): ResultadoAcao {
  return { ok: false, erro }
}
