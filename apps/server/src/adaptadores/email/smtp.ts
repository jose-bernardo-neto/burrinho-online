import nodemailer, { type Transporter } from 'nodemailer'
import type { Email, PortaEmail } from '../../portas/email.ts'

/** Envio real por SMTP (qualquer fornecedor: Resend, SES, Mailgun, Postfix…). */
export class EmailSmtp implements PortaEmail {
  constructor(
    readonly transporte: Transporter,
    readonly remetente: string,
  ) {}

  /** `url`: `smtps://utilizador:senha@smtp.exemplo.com:465` (ou `smtp://…:587` com STARTTLS). */
  static deUrl(url: string, remetente: string): EmailSmtp {
    return new EmailSmtp(nodemailer.createTransport(url), remetente)
  }

  async enviar({ para, assunto, texto }: Email): Promise<void> {
    await this.transporte.sendMail({
      from: this.remetente,
      to: para,
      subject: assunto,
      text: texto,
    })
  }
}
