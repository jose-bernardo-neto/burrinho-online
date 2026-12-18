/** Porta de saída: envio de emails transacionais (verificação, recuperação). */
export interface Email {
  para: string
  assunto: string
  texto: string
}

export interface PortaEmail {
  enviar(email: Email): Promise<void>
}
