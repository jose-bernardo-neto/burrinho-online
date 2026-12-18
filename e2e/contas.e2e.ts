import { expect, test } from '@playwright/test'
import {
  abrirLinkDoEmail,
  emailUnico,
  PALAVRA_PASSE_TESTE,
  preencherRegisto,
  registar,
  semSom,
} from './auxiliares.ts'

test.beforeEach(async ({ page }) => semSom(page))

test('contas: registar, sair, palavra-passe errada e voltar a entrar', async ({ page }) => {
  const email = emailUnico('conta')
  await page.goto('/')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await registar(page, 'Conta E2E', email)
  await expect(page.getByTestId('utilizador')).toHaveText('Conta E2E')

  await page.getByRole('button', { name: 'Sair' }).click()
  await expect(page.getByTestId('utilizador')).toBeHidden()

  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('textbox', { name: 'Palavra-passe' }).fill('errada-123')
  await page.getByRole('button', { name: 'Entrar', exact: true }).last().click()
  await expect(page.getByRole('alert')).toHaveText('Email ou palavra-passe errados.')

  await page.getByRole('textbox', { name: 'Palavra-passe' }).fill(PALAVRA_PASSE_TESTE)
  await page.getByRole('button', { name: 'Entrar', exact: true }).last().click()
  await expect(page.getByTestId('utilizador')).toHaveText('Conta E2E')
})

test('contas: registar um email que já existe não o revela nem mexe na conta', async ({ page }) => {
  const email = emailUnico('repetido')
  await page.goto('/')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await registar(page, 'Primeiro', email)
  await page.getByRole('button', { name: 'Sair' }).click()
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  // Com verificação obrigatória a resposta é igual à de um email novo (anti-enumeração).
  await preencherRegisto(page, 'Segundo', email)
  await expect(page.getByRole('heading', { name: 'Confirma o email' })).toBeVisible()

  await page.getByRole('button', { name: 'Já confirmei — entrar' }).click()
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('textbox', { name: 'Palavra-passe' }).fill(PALAVRA_PASSE_TESTE)
  await page.getByRole('button', { name: 'Entrar', exact: true }).last().click()
  await expect(page.getByTestId('utilizador')).toHaveText('Primeiro')
})

test('contas: sem confirmar o email não entra; o link confirma e inicia sessão', async ({
  page,
}) => {
  const email = emailUnico('porconfirmar')
  await page.goto('/')
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await preencherRegisto(page, 'Por Confirmar', email)
  await expect(page.getByRole('heading', { name: 'Confirma o email' })).toBeVisible()
  await expect(page.getByText(email)).toBeVisible()

  // Tentar entrar antes de confirmar: volta ao aviso e o servidor reenvia o link.
  await page.getByRole('button', { name: 'Já confirmei — entrar' }).click()
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('textbox', { name: 'Palavra-passe' }).fill(PALAVRA_PASSE_TESTE)
  await page.getByRole('button', { name: 'Entrar', exact: true }).last().click()
  await expect(page.getByRole('heading', { name: 'Confirma o email' })).toBeVisible()
  await expect(page.getByText('Ainda não confirmaste o email.')).toBeVisible()

  await abrirLinkDoEmail(page, email)
  await expect(page.getByTestId('utilizador')).toHaveText('Por Confirmar')
})
