import { expect, type Page } from '@playwright/test'

/** Palavra-passe das contas criadas nos testes (só existe na base temporária do e2e). */
export const PALAVRA_PASSE_TESTE = 'palavra-passe-1'

export const emailUnico = (prefixo: string) =>
  `${prefixo}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@exemplo.test`

/** Desliga o som (o Web Audio não interessa aos testes). */
export async function semSom(page: Page) {
  await page.addInitScript(() => localStorage.setItem('burrinho:som', 'false'))
}

/** Preenche o formulário de registo (o ecrã "Entrar" já tem de estar aberto). */
export async function preencherRegisto(page: Page, nome: string, email: string) {
  await page.getByRole('button', { name: 'Ainda não tens conta? Cria uma' }).click()
  await page.getByRole('textbox', { name: 'Nome' }).fill(nome)
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('textbox', { name: 'Palavra-passe' }).fill(PALAVRA_PASSE_TESTE)
  await page.getByRole('button', { name: 'Criar conta' }).click()
}

/**
 * Abre o último link enviado para o email, lido na caixa de email em memória
 * do servidor de testes (GET /api/dev/emails). Com a verificação a pessoa fica
 * com sessão e volta à página de onde se registou.
 */
export async function abrirLinkDoEmail(page: Page, email: string) {
  let link: string | undefined
  await expect
    .poll(async () => {
      const r = await page.request.get(`/api/dev/emails?para=${encodeURIComponent(email)}`)
      const mensagens = (await r.json()) as { links: string[] }[]
      link = mensagens.at(-1)?.links.at(-1)
      return link
    })
    .toBeTruthy()
  const url = new URL(link as string)
  await page.goto(`${url.pathname}${url.search}`)
}

/** Regista uma conta e confirma o email; acaba no início, com sessão. */
export async function registar(page: Page, nome: string, email: string) {
  await preencherRegisto(page, nome, email)
  await expect(page.getByRole('heading', { name: 'Confirma o email' })).toBeVisible()
  await abrirLinkDoEmail(page, email)
  await expect(page.getByTestId('utilizador')).toHaveText(nome)
}

/** Escreve uma letra com o teclado físico e confirma (Enter) ou fecha (Ctrl+Enter). */
export async function jogarLetra(page: Page, letra: string, fechar = false) {
  await page.keyboard.press(letra)
  await page.keyboard.press(fechar ? 'Control+Enter' : 'Enter')
}

export const mesa = (page: Page, texto: string) =>
  expect(page.getByRole('region', { name: `Mesa: ${texto}` })).toBeVisible()
