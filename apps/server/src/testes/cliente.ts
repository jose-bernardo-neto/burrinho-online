import type { MensagemCliente, MensagemServidor } from '@burrinho/shared'

/**
 * Cliente HTTP + WebSocket para testes de integração e de stress: guarda o
 * cookie de sessão do Better Auth como um browser faria.
 */
export class ClienteTeste {
  cookie = ''

  constructor(
    readonly base: string,
    readonly origem: string,
  ) {}

  async pedir<T = unknown>(
    metodo: string,
    caminho: string,
    corpo?: unknown,
  ): Promise<{ status: number; corpo: T }> {
    const r = await fetch(`${this.base}${caminho}`, {
      method: metodo,
      headers: {
        origin: this.origem,
        ...(corpo !== undefined && { 'content-type': 'application/json' }),
        ...(this.cookie && { cookie: this.cookie }),
      },
      body: corpo === undefined ? undefined : JSON.stringify(corpo),
    })
    this.#guardarCookies(r)
    const texto = await r.text()
    let dados: unknown = texto
    try {
      dados = texto ? JSON.parse(texto) : null
    } catch {}
    return { status: r.status, corpo: dados as T }
  }

  /** Regista e, por omissão, confirma o email pelo link (como faria a pessoa). */
  async registar(email: string, nome: string, senha = 'palavra-passe-1', confirmar = true) {
    const r = await this.pedir('POST', '/api/auth/sign-up/email', {
      email,
      name: nome,
      password: senha,
    })
    if (r.status !== 200)
      throw new Error(`registo falhou (${r.status}): ${JSON.stringify(r.corpo)}`)
    if (confirmar) await this.confirmarEmail(email)
    return r
  }

  /** Último link enviado para o endereço, lido na caixa de desenvolvimento. */
  async ultimoLink(email: string): Promise<string | null> {
    const r = await fetch(`${this.base}/api/dev/emails?para=${encodeURIComponent(email)}`)
    if (!r.ok) throw new Error(`caixa de email indisponível (${r.status})`)
    const mensagens = (await r.json()) as { links: string[] }[]
    return mensagens.at(-1)?.links.at(-1) ?? null
  }

  /** Abre o link de confirmação; com `autoSignInAfterVerification` fica com sessão. */
  async confirmarEmail(email: string) {
    const link = await this.ultimoLink(email)
    if (!link) throw new Error(`nenhum email para ${email}`)
    // O link aponta para a URL pública; aqui vai-se ao servidor de teste.
    const url = new URL(link)
    const r = await fetch(`${this.base}${url.pathname}${url.search}`, {
      redirect: 'manual',
      headers: this.cookie ? { cookie: this.cookie } : {},
    })
    this.#guardarCookies(r)
    if (r.status >= 400) throw new Error(`confirmação falhou (${r.status})`)
    return r
  }

  async entrarComEmail(email: string, senha = 'palavra-passe-1') {
    return this.pedir('POST', '/api/auth/sign-in/email', { email, password: senha })
  }

  async anonimo() {
    const r = await this.pedir('POST', '/api/auth/sign-in/anonymous')
    if (r.status !== 200) throw new Error(`sessão anónima falhou (${r.status})`)
    return r
  }

  async ligarWs(opcoes: { origem?: string | null } = {}): Promise<ClienteWs> {
    const origem = opcoes.origem === undefined ? this.origem : opcoes.origem
    const headers: Record<string, string> = {}
    if (this.cookie) headers.cookie = this.cookie
    if (origem) headers.origin = origem
    // O WebSocket do Bun aceita cabeçalhos (o do browser não).
    const ws = new WebSocket(`${this.base.replace(/^http/, 'ws')}/ws`, {
      headers,
    } as unknown as string[])
    const cliente = new ClienteWs(ws)
    await cliente.aberto
    return cliente
  }

  #guardarCookies(r: Response) {
    const novos = r.headers.getSetCookie()
    if (novos.length === 0) return
    const mapa = new Map(
      this.cookie
        .split('; ')
        .filter(Boolean)
        .map((c) => [c.split('=')[0], c] as const),
    )
    for (const c of novos) {
      const par = c.split(';')[0] ?? ''
      const nome = par.split('=')[0] ?? ''
      if (/max-age=0/i.test(c) || par.endsWith('=')) mapa.delete(nome)
      else mapa.set(nome, par)
    }
    this.cookie = [...mapa.values()].join('; ')
  }
}

type Predicado = (m: MensagemServidor) => boolean

export class ClienteWs {
  readonly recebidas: MensagemServidor[] = []
  readonly aberto: Promise<void>
  #espera: { pred: Predicado; ok: (m: MensagemServidor) => void }[] = []
  fechado = false

  constructor(readonly ws: WebSocket) {
    this.aberto = new Promise((ok, falha) => {
      ws.addEventListener('open', () => ok(), { once: true })
      ws.addEventListener('error', () => falha(new Error('WebSocket falhou')), { once: true })
      ws.addEventListener('close', (e) => falha(new Error(`WebSocket fechou (${e.code})`)), {
        once: true,
      })
    })
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(String(ev.data)) as MensagemServidor
      this.recebidas.push(m)
      const i = this.#espera.findIndex((e) => e.pred(m))
      if (i !== -1) this.#espera.splice(i, 1)[0]?.ok(m)
    })
    ws.addEventListener('close', () => {
      this.fechado = true
    })
  }

  enviar(m: MensagemCliente | Record<string, unknown> | string) {
    this.ws.send(typeof m === 'string' ? m : JSON.stringify(m))
  }

  /** Espera pela próxima mensagem (a partir de agora) que satisfaça o predicado. */
  esperar(pred: Predicado = () => true, ms = 3000): Promise<MensagemServidor> {
    return new Promise((ok, falha) => {
      const entrada = {
        pred,
        ok: (m: MensagemServidor) => {
          clearTimeout(t)
          ok(m)
        },
      }
      const t = setTimeout(() => {
        this.#espera = this.#espera.filter((e) => e !== entrada)
        falha(new Error('tempo esgotado à espera de mensagem'))
      }, ms)
      this.#espera.push(entrada)
    })
  }

  /** Última mensagem recebida que satisfaz o predicado, já recebida ou futura. */
  async ultimaOuProxima(pred: Predicado, ms = 3000): Promise<MensagemServidor> {
    const ja = [...this.recebidas].reverse().find(pred)
    return ja ?? this.esperar(pred, ms)
  }

  fechar() {
    this.ws.close()
  }
}

export const eEstado = (m: MensagemServidor): m is Extract<MensagemServidor, { t: 'estado' }> =>
  m.t === 'estado'
export const eSala = (m: MensagemServidor): m is Extract<MensagemServidor, { t: 'sala' }> =>
  m.t === 'sala'
export const eErro = (m: MensagemServidor): m is Extract<MensagemServidor, { t: 'erro' }> =>
  m.t === 'erro'
