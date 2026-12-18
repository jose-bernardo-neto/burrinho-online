import { afterAll, describe, expect, test } from 'bun:test'
import nodemailer from 'nodemailer'
import type { Armazenamento } from '../portas/armazenamento.ts'
import { CaixaEmailMemoria } from './email/memoria.ts'
import { EmailSmtp } from './email/smtp.ts'
import { armazenamentoMemoria } from './memoria/armazenamento.ts'
import { armazenamentoRedis } from './redis/armazenamento.ts'

/**
 * Contrato das portas de armazenamento: os mesmos testes para cada adaptador.
 * O Redis só corre com TEST_REDIS_URL (no CI há um serviço Redis).
 */
const REDIS = process.env.TEST_REDIS_URL

const fabricas: [string, (() => Promise<Armazenamento>) | null][] = [
  ['memória', async () => armazenamentoMemoria()],
  [
    'redis',
    REDIS
      ? () =>
          armazenamentoRedis({
            url: REDIS,
            prefixo: `teste-${crypto.randomUUID()}`,
            inatividadeMs: 60_000,
          })
      : null,
  ],
]

const esperar = (ms: number) => new Promise((ok) => setTimeout(ok, ms))

for (const [nome, fabrica] of fabricas) {
  describe.skipIf(!fabrica)(`armazenamento: ${nome}`, () => {
    let a: Armazenamento
    const abertos: Armazenamento[] = []
    const novo = async () => {
      const x = await (fabrica as () => Promise<Armazenamento>)()
      abertos.push(x)
      return x
    }
    afterAll(async () => {
      for (const x of abertos) await x.fechar()
    })

    test('coleção: criar, ler, atualizar com a versão certa', async () => {
      a = await novo()
      expect(await a.salas.obter('X')).toBeNull()
      expect(await a.salas.guardar('X', { n: 1 }, { versaoEsperada: 0, atividade: 10 })).toBe(1)
      // Criar outra vez (versão 0) é conflito.
      expect(await a.salas.guardar('X', { n: 9 }, { versaoEsperada: 0, atividade: 10 })).toBeNull()
      expect(await a.salas.guardar('X', { n: 2 }, { versaoEsperada: 1, atividade: 20 })).toBe(2)
      // Versão desatualizada: conflito e nada muda.
      expect(await a.salas.guardar('X', { n: 3 }, { versaoEsperada: 1, atividade: 30 })).toBeNull()
      expect(await a.salas.obter('X')).toEqual({
        dados: { n: 2 },
        versao: 2,
        atividade: 20,
        dono: null,
      })
    })

    test('coleção: compare-and-set com escritas concorrentes deixa passar só uma', async () => {
      a = await novo()
      await a.partidas.guardar('P', { n: 0 }, { versaoEsperada: 0, atividade: 0 })
      const resultados = await Promise.all(
        Array.from({ length: 20 }, (_, i) =>
          a.partidas.guardar('P', { n: i }, { versaoEsperada: 1, atividade: i }),
        ),
      )
      expect(resultados.filter((r) => r !== null)).toEqual([2])
    })

    test('coleção: tocar, apagar, ids e índice por dono', async () => {
      a = await novo()
      await a.salas.guardar('A', 1, { versaoEsperada: 0, atividade: 1, dono: 'ana' })
      await a.salas.guardar('B', 2, { versaoEsperada: 0, atividade: 1, dono: 'ana' })
      await a.salas.guardar('C', 3, { versaoEsperada: 0, atividade: 1, dono: 'rui' })
      expect((await a.salas.idsDoDono('ana')).sort()).toEqual(['A', 'B'])

      // Mudar de dono move o índice; omitir o dono mantém-no.
      await a.salas.guardar('B', 2, { versaoEsperada: 1, atividade: 2, dono: 'rui' })
      await a.salas.guardar('C', 3, { versaoEsperada: 1, atividade: 2 })
      expect(await a.salas.idsDoDono('ana')).toEqual(['A'])
      expect((await a.salas.idsDoDono('rui')).sort()).toEqual(['B', 'C'])

      await a.salas.tocar('A', 99)
      expect((await a.salas.obter('A'))?.atividade).toBe(99)
      expect((await a.salas.obter('A'))?.versao).toBe(1)

      await a.salas.apagar('A')
      expect(await a.salas.obter('A')).toBeNull()
      expect(await a.salas.idsDoDono('ana')).toEqual([])
      expect((await a.salas.ids()).sort()).toEqual(['B', 'C'])
      await a.salas.tocar('nao-existe', 1)
      expect(await a.salas.obter('nao-existe')).toBeNull()
    })

    test('contadores: janela fixa por chave', async () => {
      a = await novo()
      expect(await a.contadores.incrementar('ip:1', 200)).toBe(1)
      expect(await a.contadores.incrementar('ip:1', 200)).toBe(2)
      expect(await a.contadores.incrementar('ip:2', 200)).toBe(1)
      await esperar(260)
      expect(await a.contadores.incrementar('ip:1', 200)).toBe(1)
    })

    test('presenças: contam ligações por membro', async () => {
      a = await novo()
      await a.presencas.alterar('sala', 'u1', 1)
      await a.presencas.alterar('sala', 'u1', 1)
      await a.presencas.alterar('sala', 'u2', 1)
      await a.presencas.alterar('sala', 'u1', -1)
      expect([...(await a.presencas.ligados('sala'))].sort()).toEqual(['u1', 'u2'])
      await a.presencas.alterar('sala', 'u1', -1)
      expect([...(await a.presencas.ligados('sala'))]).toEqual(['u2'])
      await a.presencas.apagar('sala')
      expect((await a.presencas.ligados('sala')).size).toBe(0)
    })

    test('barramento: entrega a todos os subscritores e para ao cancelar', async () => {
      a = await novo()
      const recebidas: string[] = []
      const cancelar1 = await a.barramento.subscrever('canal', (m) => recebidas.push(`1:${m}`))
      const cancelar2 = await a.barramento.subscrever('canal', (m) => recebidas.push(`2:${m}`))
      await a.barramento.publicar('canal', 'ola')
      await a.barramento.publicar('outro', 'nada')
      await esperar(80)
      expect(recebidas.sort()).toEqual(['1:ola', '2:ola'])

      await cancelar1()
      await a.barramento.publicar('canal', 'adeus')
      await esperar(80)
      expect(recebidas.filter((m) => m.endsWith('adeus'))).toEqual(['2:adeus'])
      await cancelar2()
    })
  })
}

describe.skipIf(!REDIS)('redis: várias instâncias', () => {
  test('duas instâncias partilham o estado e os avisos', async () => {
    const prefixo = `teste-${crypto.randomUUID()}`
    const opcoes = { url: REDIS as string, prefixo, inatividadeMs: 60_000 }
    const [a, b] = await Promise.all([armazenamentoRedis(opcoes), armazenamentoRedis(opcoes)])
    try {
      const recebidas: string[] = []
      await b.barramento.subscrever('sala:X', (m) => recebidas.push(m))
      await a.salas.guardar('X', { ok: true }, { versaoEsperada: 0, atividade: 1 })
      await a.barramento.publicar('sala:X', 'mudou')
      await esperar(80)
      expect(recebidas).toEqual(['mudou'])
      expect((await b.salas.obter('X'))?.dados).toEqual({ ok: true })
      expect(await a.contadores.incrementar('k', 5000)).toBe(1)
      expect(await b.contadores.incrementar('k', 5000)).toBe(2)
    } finally {
      await a.fechar()
      await b.fechar()
    }
  })
})

describe('email', () => {
  test('caixa em memória guarda as mensagens e os links', async () => {
    const caixa = new CaixaEmailMemoria()
    await caixa.enviar({ para: 'Ana@Teste.ao', assunto: 'A', texto: 'abre: https://x.test/v?t=1' })
    await caixa.enviar({ para: 'rui@teste.ao', assunto: 'B', texto: 'sem link' })
    expect(caixa.listar('ana@teste.ao')).toHaveLength(1)
    expect(caixa.ultimoLink('ana@teste.ao')).toBe('https://x.test/v?t=1')
    expect(caixa.ultimoLink('rui@teste.ao')).toBeNull()
  })

  test('SMTP monta a mensagem com remetente, destino e assunto', async () => {
    const transporte = nodemailer.createTransport({ jsonTransport: true })
    const envios: unknown[] = []
    const original = transporte.sendMail.bind(transporte)
    transporte.sendMail = (async (m: Parameters<typeof original>[0]) => {
      const r = await original(m)
      envios.push(JSON.parse(String(r.message)))
      return r
    }) as typeof transporte.sendMail
    const smtp = new EmailSmtp(transporte, 'Burrinho <nao-responder@exemplo.ao>')
    await smtp.enviar({ para: 'ana@teste.ao', assunto: 'Olá', texto: 'Corpo' })
    expect(envios[0]).toMatchObject({
      from: { address: 'nao-responder@exemplo.ao' },
      to: [{ address: 'ana@teste.ao' }],
      subject: 'Olá',
      text: 'Corpo',
    })
  })
})
