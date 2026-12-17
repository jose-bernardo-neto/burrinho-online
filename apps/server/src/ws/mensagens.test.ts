import { describe, expect, test } from 'bun:test'
import { lerMensagemCliente, paraAcao } from './mensagens.ts'

describe('lerMensagemCliente', () => {
  test('aceita mensagens válidas em texto ou objeto', () => {
    expect(lerMensagemCliente('{"t":"entrar","partidaId":"p","token":"k"}')).toEqual({
      t: 'entrar',
      partidaId: 'p',
      token: 'k',
    })
    expect(lerMensagemCliente({ t: 'letra', seq: 3, letra: 'A', fechar: true, extra: 1 })).toEqual({
      t: 'letra',
      seq: 3,
      letra: 'A',
      fechar: true,
    })
    expect(lerMensagemCliente({ t: 'interrogar', seq: 0 })).toEqual({ t: 'interrogar', seq: 0 })
    expect(lerMensagemCliente({ t: 'responder', seq: 1, palavra: 'Brasil' })).toEqual({
      t: 'responder',
      seq: 1,
      palavra: 'Brasil',
    })
    expect(lerMensagemCliente({ t: 'continuar', seq: 9 })).toEqual({ t: 'continuar', seq: 9 })
  })

  test('rejeita formas inválidas', () => {
    for (const dado of [
      'não é json',
      '[]',
      null,
      42,
      { t: 'desconhecida' },
      { t: 'entrar', partidaId: 1, token: 'k' },
      { t: 'entrar', partidaId: 'p'.repeat(200), token: 'k' },
      { t: 'letra', seq: '1', letra: 'A', fechar: false },
      { t: 'letra', seq: 1.5, letra: 'A', fechar: false },
      { t: 'letra', seq: -1, letra: 'A', fechar: false },
      { t: 'letra', seq: 1, letra: 'A', fechar: 'sim' },
      { t: 'letra', seq: 1, letra: 'ABCDE', fechar: false },
      { t: 'responder', seq: 1, palavra: 'x'.repeat(101) },
      { t: 'continuar' },
    ]) {
      expect(lerMensagemCliente(dado)).toBeNull()
    }
  })
})

describe('paraAcao', () => {
  test('traduz mensagens em ações do motor', () => {
    expect(paraAcao({ t: 'letra', seq: 1, letra: 'A', fechar: false })).toEqual({
      tipo: 'JOGAR_LETRA',
      seq: 1,
      letra: 'A',
      fechar: false,
    })
    expect(paraAcao({ t: 'responder', seq: 2, palavra: 'Peru' })).toEqual({
      tipo: 'RESPONDER',
      seq: 2,
      palavra: 'Peru',
    })
  })
})
