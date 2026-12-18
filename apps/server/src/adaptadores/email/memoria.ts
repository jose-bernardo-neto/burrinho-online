import type { Email, PortaEmail } from '../../portas/email.ts'

export interface EmailGuardado extends Email {
  enviadoEm: number
  /** Links encontrados no texto (verificação, recuperação). */
  links: string[]
}

/**
 * Caixa de correio em memória, para desenvolvimento e testes. Nunca é usada em
 * produção (a configuração exige SMTP). O conteúdo só sai pelo endpoint de
 * desenvolvimento `/api/dev/emails`.
 */
export class CaixaEmailMemoria implements PortaEmail {
  readonly #mensagens: EmailGuardado[] = []

  constructor(readonly opcoes: { avisarNaConsola?: boolean; maximo?: number } = {}) {}

  async enviar(email: Email): Promise<void> {
    const links = email.texto.match(/https?:\/\/\S+/g) ?? []
    this.#mensagens.push({ ...email, enviadoEm: Date.now(), links })
    const maximo = this.opcoes.maximo ?? 500
    if (this.#mensagens.length > maximo) this.#mensagens.splice(0, this.#mensagens.length - maximo)
    if (this.opcoes.avisarNaConsola) {
      // Só o aviso: o link fica na caixa (GET /api/dev/emails), não nos logs.
      console.log(`[email] para=${email.para} assunto="${email.assunto}" (ver /api/dev/emails)`)
    }
  }

  listar(para?: string): EmailGuardado[] {
    const alvo = para?.toLowerCase()
    return this.#mensagens.filter((m) => !alvo || m.para.toLowerCase() === alvo)
  }

  /** Último link enviado para um endereço (ou `null`). */
  ultimoLink(para: string): string | null {
    return this.listar(para).at(-1)?.links.at(-1) ?? null
  }

  limpar(): void {
    this.#mensagens.length = 0
  }
}
