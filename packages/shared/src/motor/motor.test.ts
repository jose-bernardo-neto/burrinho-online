import { describe, expect, test } from 'bun:test'
import { criarIndice } from '../dicionario.ts'
import { aplicar, criarPartida, letrasRecebidas } from './motor.ts'
import {
  type Acao,
  BURRINHO,
  type CodigoErro,
  type Configuracao,
  type EstadoPartida,
  type Resultado,
} from './tipos.ts'

// ── Preparação ───────────────────────────────────────────────────────────────

const T0 = 1_000_000
const AA = 0
const BB = 1
const CC = 2

const dicionario = criarIndice([
  { id: 'brasil', grafias: ['Brasil'] },
  { id: 'irao', grafias: ['Irão', 'Irã'] },
  { id: 'guine', grafias: ['Guiné'] },
  { id: 'guine-bissau', grafias: ['Guiné-Bissau'] },
  { id: 'costa-rica', grafias: ['Costa Rica'] },
  { id: 'peru', grafias: ['Peru'] },
  { id: 'maca', grafias: ['Maçã'] },
])

type SemSeq<A> = A extends unknown ? Omit<A, 'seq'> : never
type AcaoSemSeq = SemSeq<Acao>

function nova(extra: Partial<Configuracao> = {}): EstadoPartida {
  const r = criarPartida(
    {
      tema: 'paises',
      jogadores: ['AA', 'BB', 'CC'],
      exigirAcentos: false,
      tempoJogadaSeg: 15,
      tempoInterrogacaoSeg: 20,
      ...extra,
    },
    T0,
  )
  if (!r.ok) throw new Error(r.erros.join(', '))
  return r.estado
}

function ok(estado: EstadoPartida, acao: AcaoSemSeq, agora = T0): EstadoPartida {
  const r = aplicar(estado, { ...acao, seq: estado.seq } as Acao, { agora, dicionario })
  if (!r.ok) throw new Error(`Ação ${acao.tipo} falhou: ${r.erro}`)
  return r.estado
}

function erro(estado: EstadoPartida, acao: AcaoSemSeq, agora = T0): CodigoErro {
  const r = aplicar(estado, { ...acao, seq: estado.seq } as Acao, { agora, dicionario })
  if (r.ok) throw new Error(`Ação ${acao.tipo} devia falhar`)
  return r.erro
}

const letra = (l: string, fechar = false): AcaoSemSeq => ({ tipo: 'JOGAR_LETRA', letra: l, fechar })
const interrogar: AcaoSemSeq = { tipo: 'INTERROGAR' }
const responder = (palavra: string): AcaoSemSeq => ({ tipo: 'RESPONDER', palavra })
const tempo: AcaoSemSeq = { tipo: 'TEMPO_ESGOTADO' }
const continuar: AcaoSemSeq = { tipo: 'CONTINUAR' }

/** Joga cada caractere de `texto` sem fechar. */
function jogar(estado: EstadoPartida, texto: string): EstadoPartida {
  let e = estado
  for (const l of texto) e = ok(e, letra(l))
  return e
}

/** Joga `texto` e fecha na última letra. */
function jogarEFechar(estado: EstadoPartida, texto: string): EstadoPartida {
  return ok(jogar(estado, texto.slice(0, -1)), letra(texto.slice(-1), true))
}

function resultado<T extends Resultado['tipo']>(e: EstadoPartida, tipo: T) {
  expect(e.resultado?.tipo).toBe(tipo)
  return e.resultado as Extract<Resultado, { tipo: T }>
}

function comPenalizacoes(e: EstadoPartida, indice: number, n: number): EstadoPartida {
  const copia = structuredClone(e)
  const jogador = copia.jogadores[indice]
  if (!jogador) throw new Error('jogador inexistente')
  jogador.penalizacoes = n
  return copia
}

// ── Criação ──────────────────────────────────────────────────────────────────

describe('criarPartida', () => {
  test('começa em JOGADA com o primeiro jogador cadastrado e o cronómetro a correr', () => {
    const e = nova({ jogadores: [' jn ', 'ab'] })
    expect(e.fase).toBe('JOGADA')
    expect(e.vez).toBe(0)
    expect(e.seq).toBe(1)
    expect(e.mesa).toBe('')
    expect(e.prazo).toBe(T0 + 15_000)
    expect(e.jogadores).toEqual([
      { iniciais: 'JN', penalizacoes: 0 },
      { iniciais: 'AB', penalizacoes: 0 },
    ])
  })

  test('devolve os erros de configuração', () => {
    const r = criarPartida(
      {
        tema: 'paises',
        jogadores: ['JN'],
        exigirAcentos: false,
        tempoJogadaSeg: 15,
        tempoInterrogacaoSeg: null,
      },
      T0,
    )
    expect(r).toEqual({ ok: false, erros: ['JOGADORES_INSUFICIENTES'] })
  })
})

// ── Jogada ───────────────────────────────────────────────────────────────────

describe('jogar letra', () => {
  test('acrescenta ao fim, passa a vez e reinicia o cronómetro', () => {
    const e = ok(nova(), letra('b'), T0 + 3_000)
    expect(e.mesa).toBe('B')
    expect(e.vez).toBe(BB)
    expect(e.autorUltimaLetra).toBe(AA)
    expect(e.prazo).toBe(T0 + 3_000 + 15_000)
    expect(e.seq).toBe(2)
  })

  test('a ordem é circular pela ordem de cadastro', () => {
    const e = jogar(nova(), 'BRA')
    expect(e.vez).toBe(AA)
    expect(e.autorUltimaLetra).toBe(CC)
  })

  test('rejeita caracteres e separadores inválidos', () => {
    expect(erro(nova(), letra('1'))).toBe('LETRA_INVALIDA')
    expect(erro(nova(), letra('Ç'))).toBe('LETRA_INVALIDA')
    expect(erro(nova(), letra(' '))).toBe('SEPARADOR_INVALIDO')
    expect(erro(jogar(nova(), 'COSTA '), letra('-'))).toBe('SEPARADOR_INVALIDO')
  })

  test('aceita Ç quando a sala exige acentos', () => {
    expect(jogar(nova({ exigirAcentos: true }), 'MAÇ').mesa).toBe('MAÇ')
  })

  test('rejeita jogadas depois do prazo', () => {
    expect(erro(nova(), letra('B'), T0 + 15_000)).toBe('PRAZO_ESGOTADO')
  })

  test('rejeita ações com seq desatualizado', () => {
    const e = nova()
    const r = aplicar(
      e,
      { tipo: 'JOGAR_LETRA', seq: e.seq - 1, letra: 'B', fechar: false },
      { agora: T0, dicionario },
    )
    expect(r).toEqual({ ok: false, erro: 'SEQ_DESATUALIZADO' })
  })

  test('não altera o estado recebido', () => {
    const e = nova()
    const copia = structuredClone(e)
    ok(e, letra('B'))
    expect(e).toEqual(copia)
  })

  test('formar uma palavra válida sem fechar não termina a palavra', () => {
    const e = jogar(nova(), 'PERU')
    expect(e.fase).toBe('JOGADA')
    expect(e.mesa).toBe('PERU')
  })
})

// ── Fechar palavra ───────────────────────────────────────────────────────────

describe('fechar palavra', () => {
  test('fecho válido: palavra fica usada e quem fechou começa a próxima', () => {
    // AA G, BB U, CC I, AA N, BB E + fechar
    const e = jogarEFechar(nova(), 'GUINE')
    const r = resultado(e, 'FECHO_VALIDO')
    expect(r.jogador).toBe(BB)
    expect(r.palavra).toBe('Guiné')
    expect(r.mesa).toBe('GUINE')
    expect(e.fase).toBe('RESULTADO')
    expect(e.prazo).toBeNull()
    expect(e.mesa).toBe('')
    expect(e.proximoAComecar).toBe(BB)
    expect(e.usadas).toEqual([{ entradaId: 'guine', palavra: 'Guiné', jogador: BB }])
    expect(e.jogadores.every((j) => j.penalizacoes === 0)).toBe(true)
  })

  test('palavras compostas com hífen e espaço', () => {
    expect(resultado(jogarEFechar(nova(), 'GUINE-BISSAU'), 'FECHO_VALIDO').palavra).toBe(
      'Guiné-Bissau',
    )
    expect(resultado(jogarEFechar(nova(), 'COSTA RICA'), 'FECHO_VALIDO').palavra).toBe('Costa Rica')
  })

  test('fecho de palavra inexistente: quem fechou é penalizado, começa o seguinte', () => {
    // AA X, BB P + fechar
    const e = jogarEFechar(nova(), 'XP')
    const r = resultado(e, 'FECHO_INVALIDO')
    expect(r.motivo).toBe('NAO_EXISTE')
    expect(r.penalizacao).toEqual({ jogador: BB, letra: 'B', eliminado: false })
    expect(e.jogadores[BB]?.penalizacoes).toBe(1)
    expect(e.proximoAComecar).toBe(CC)
  })

  test('fecho de palavra já usada é inválido', () => {
    let e = ok(jogarEFechar(nova(), 'GUINE'), continuar) // BB começa
    e = jogarEFechar(e, 'GUINE') // BB G, CC U, AA I, BB N, CC E + fechar
    const r = resultado(e, 'FECHO_INVALIDO')
    expect(r.jogador).toBe(CC)
    expect(r.motivo).toBe('JA_USADA')
    expect(e.proximoAComecar).toBe(AA)
  })

  test('grafias pt-PT e pt-BR são a mesma entrada', () => {
    const e = jogarEFechar(nova(), 'IRA') // Irã
    expect(resultado(e, 'FECHO_VALIDO').palavra).toBe('Irão')
    const depois = jogarEFechar(ok(e, continuar), 'IRAO')
    expect(resultado(depois, 'FECHO_INVALIDO').motivo).toBe('JA_USADA')
  })

  test('com acentos exigidos o Ç tem de estar na mesa', () => {
    const certo = jogarEFechar(nova({ exigirAcentos: true }), 'MAÇA')
    expect(resultado(certo, 'FECHO_VALIDO').palavra).toBe('Maçã')
    const errado = jogarEFechar(nova({ exigirAcentos: true }), 'MACA')
    expect(resultado(errado, 'FECHO_INVALIDO').motivo).toBe('NAO_EXISTE')
  })

  test('continuar inicia nova palavra com mesa vazia', () => {
    const e = ok(jogarEFechar(nova(), 'GUINE'), continuar, T0 + 60_000)
    expect(e.fase).toBe('JOGADA')
    expect(e.vez).toBe(BB)
    expect(e.mesa).toBe('')
    expect(e.resultado).toBeNull()
    expect(e.prazo).toBe(T0 + 60_000 + 15_000)
  })
})

// ── Tempo da jogada ──────────────────────────────────────────────────────────

describe('tempo da jogada', () => {
  test('não dispara antes do prazo', () => {
    expect(erro(nova(), tempo, T0 + 14_999)).toBe('PRAZO_NAO_ATINGIDO')
  })

  test('penaliza o jogador da vez, descarta a palavra e começa o seguinte', () => {
    const e1 = jogar(nova(), 'BR') // vez de CC
    const e = ok(e1, tempo, (e1.prazo ?? 0) + 1)
    const r = resultado(e, 'TEMPO_JOGADA')
    expect(r.jogador).toBe(CC)
    expect(r.mesa).toBe('BR')
    expect(r.penalizacao.letra).toBe('B')
    expect(e.mesa).toBe('')
    expect(e.proximoAComecar).toBe(AA)
  })
})

// ── Interrogação ─────────────────────────────────────────────────────────────

describe('interrogação', () => {
  /** AA B, BB R; CC interroga BB. */
  const interrogado = (extra: Partial<Configuracao> = {}) =>
    ok(jogar(nova(extra), 'BR'), interrogar, T0 + 1_000)

  test('não é possível com a mesa vazia', () => {
    expect(erro(nova(), interrogar)).toBe('MESA_VAZIA')
  })

  test('o interrogado é quem colocou a última letra e o cronómetro muda', () => {
    const e = interrogado()
    expect(e.fase).toBe('INTERROGACAO')
    expect(e.interrogacao).toEqual({ interrogador: CC, interrogado: BB })
    expect(e.prazo).toBe(T0 + 1_000 + 20_000)
  })

  test('não aceita letras durante a interrogação', () => {
    expect(erro(interrogado(), letra('A'))).toBe('FASE_INVALIDA')
  })

  test('resposta que não começa com a mesa: interrogado penalizado', () => {
    const e = ok(interrogado(), responder('Peru'))
    const r = resultado(e, 'INTERROGACAO_INVALIDA')
    expect(r.motivo).toBe('NAO_COMECA_COM_MESA')
    expect(r.penalizacao.jogador).toBe(BB)
    expect(e.proximoAComecar).toBe(CC)
  })

  test('resposta inexistente: interrogado penalizado, interrogador começa', () => {
    const e = ok(interrogado(), responder('Brazil'))
    expect(resultado(e, 'INTERROGACAO_INVALIDA').motivo).toBe('NAO_EXISTE')
    expect(e.jogadores[BB]?.penalizacoes).toBe(1)
    expect(e.proximoAComecar).toBe(CC)
  })

  test('resposta válida: interrogador penalizado, mas é ele quem começa', () => {
    const e = ok(interrogado(), responder('  brasil '))
    const r = resultado(e, 'INTERROGACAO_VALIDA')
    expect(r.palavra).toBe('Brasil')
    expect(r.resposta).toBe('brasil')
    expect(r.penalizacao).toEqual({ jogador: CC, letra: 'B', eliminado: false })
    expect(e.usadas).toEqual([{ entradaId: 'brasil', palavra: 'Brasil', jogador: BB }])
    expect(e.proximoAComecar).toBe(CC)
  })

  test('resposta igual à mesa é válida', () => {
    let e = ok(jogar(nova(), 'PER'), letra('U')) // AA P, BB E, CC R, AA U; vez de BB
    e = ok(ok(e, interrogar), responder('Peru'))
    expect(resultado(e, 'INTERROGACAO_VALIDA').interrogado).toBe(AA)
  })

  test('resposta já usada é inválida', () => {
    let e = ok(jogarEFechar(nova(), 'BRASIL'), continuar) // CC fechou e começa
    e = ok(jogar(e, 'BR'), interrogar) // CC B, AA R; BB interroga AA
    e = ok(e, responder('Brasil'))
    const r = resultado(e, 'INTERROGACAO_INVALIDA')
    expect(r.motivo).toBe('JA_USADA')
    expect(r.penalizacao.jogador).toBe(AA)
    expect(e.proximoAComecar).toBe(BB)
  })

  test('tempo esgotado na interrogação conta como resposta inválida', () => {
    const e1 = interrogado()
    expect(erro(e1, responder('Brasil'), e1.prazo ?? 0)).toBe('PRAZO_ESGOTADO')
    const e = ok(e1, tempo, e1.prazo ?? 0)
    const r = resultado(e, 'INTERROGACAO_INVALIDA')
    expect(r.motivo).toBe('TEMPO_ESGOTADO')
    expect(r.resposta).toBeNull()
    expect(r.penalizacao.jogador).toBe(BB)
    expect(e.proximoAComecar).toBe(CC)
  })

  test('interrogação sem cronómetro não expira', () => {
    const e = interrogado({ tempoInterrogacaoSeg: null })
    expect(e.prazo).toBeNull()
    expect(erro(e, tempo, T0 + 999_999)).toBe('SEM_PRAZO')
    expect(ok(e, responder('Brasil'), T0 + 999_999).fase).toBe('RESULTADO')
  })

  describe('com acentos exigidos', () => {
    test('a resposta tem de ter os acentos certos', () => {
      const base = ok(jogar(nova({ exigirAcentos: true }), 'IR'), interrogar)
      expect(resultado(ok(base, responder('Irao')), 'INTERROGACAO_INVALIDA').motivo).toBe(
        'NAO_EXISTE',
      )
      expect(resultado(ok(base, responder('irã')), 'INTERROGACAO_VALIDA').palavra).toBe('Irão')
    })

    test('C na mesa não serve para uma palavra com Ç', () => {
      const comC = ok(jogar(nova({ exigirAcentos: true }), 'MAC'), interrogar)
      expect(resultado(ok(comC, responder('Maçã')), 'INTERROGACAO_INVALIDA').motivo).toBe(
        'NAO_COMECA_COM_MESA',
      )
      const comCedilha = ok(jogar(nova({ exigirAcentos: true }), 'MAÇ'), interrogar)
      expect(resultado(ok(comCedilha, responder('maçã')), 'INTERROGACAO_VALIDA').palavra).toBe(
        'Maçã',
      )
    })
  })

  test('resposta vazia é rejeitada sem penalização', () => {
    expect(erro(interrogado(), responder('   '))).toBe('RESPOSTA_VAZIA')
  })
})

// ── Penalizações, eliminação e fim ───────────────────────────────────────────

describe('penalizações e eliminação', () => {
  test('cada penalização dá a letra seguinte de BURRINHO', () => {
    for (let k = 0; k < BURRINHO.length; k++) {
      // AA X + fechar → AA penalizado
      const e = jogarEFechar(comPenalizacoes(nova(), AA, k), 'X')
      const r = resultado(e, 'FECHO_INVALIDO')
      expect(r.penalizacao.letra).toBe(BURRINHO[k] ?? '')
      expect(r.penalizacao.eliminado).toBe(k === BURRINHO.length - 1)
    }
    expect(letrasRecebidas(3)).toBe('BUR')
  })

  test('eliminado é saltado na ordem dos turnos', () => {
    let e = jogarEFechar(comPenalizacoes(nova(), BB, 7), 'XP') // BB fecha mal → eliminado
    expect(resultado(e, 'FECHO_INVALIDO').penalizacao.eliminado).toBe(true)
    expect(e.proximoAComecar).toBe(CC)
    e = ok(e, continuar)
    e = ok(e, letra('A')) // CC joga
    expect(e.vez).toBe(AA)
    e = ok(e, letra('B')) // AA joga
    expect(e.vez).toBe(CC)
  })

  test('interrogador eliminado: começa o próximo ativo depois dele', () => {
    let e = comPenalizacoes(jogar(nova(), 'BR'), CC, 7)
    e = ok(ok(e, interrogar), responder('Brasil'))
    expect(resultado(e, 'INTERROGACAO_VALIDA').penalizacao.eliminado).toBe(true)
    expect(e.proximoAComecar).toBe(AA)
  })

  test('começa quem estava destinado se continuar ativo, mesmo que outro seja eliminado', () => {
    let e = comPenalizacoes(jogar(nova(), 'BR'), BB, 7)
    e = ok(ok(e, interrogar), responder('Xyz')) // BB elimina-se, CC (interrogador) começa
    expect(resultado(e, 'INTERROGACAO_INVALIDA').penalizacao.eliminado).toBe(true)
    expect(e.proximoAComecar).toBe(CC)
  })

  test('partida termina quando resta um jogador ativo', () => {
    let e = comPenalizacoes(nova({ jogadores: ['AA', 'BB'] }), BB, 7)
    e = jogarEFechar(e, 'XP') // AA X, BB P + fechar
    expect(e.fase).toBe('FIM')
    expect(e.vencedor).toBe(AA)
    expect(e.proximoAComecar).toBeNull()
    expect(resultado(e, 'FECHO_INVALIDO').penalizacao.eliminado).toBe(true)
    expect(erro(e, continuar)).toBe('PARTIDA_TERMINADA')
  })
})

describe('fases', () => {
  test('continuar só existe em RESULTADO', () => {
    expect(erro(nova(), continuar)).toBe('FASE_INVALIDA')
  })

  test('responder só existe em INTERROGACAO', () => {
    expect(erro(nova(), responder('Brasil'))).toBe('FASE_INVALIDA')
  })

  test('em RESULTADO não corre cronómetro', () => {
    const e = jogarEFechar(nova(), 'GUINE')
    expect(e.prazo).toBeNull()
    expect(erro(e, tempo, T0 + 999_999)).toBe('SEM_PRAZO')
  })
})
