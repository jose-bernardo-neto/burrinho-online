import { expect, test } from '@playwright/test'
import { jogarLetra, mesa, semSom } from './auxiliares.ts'

test.beforeEach(async ({ page }) => semSom(page))

test('pass-and-play: criar partida, jogar, fechar e retomar depois de recarregar', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Nova partida' }).click()

  const iniciais = page.getByRole('textbox', { name: 'Iniciais do jogador' })
  for (const j of ['AA', 'BB']) {
    await iniciais.fill(j)
    await iniciais.press('Enter')
  }
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { name: /Vez de AA/ })).toBeVisible()

  // Escrever depressa não perde letras (fila de jogadas).
  for (const l of ['P', 'E', 'R']) await jogarLetra(page, l)
  await mesa(page, 'PER')

  // A partida sobrevive a um recarregamento.
  await page.reload()
  await mesa(page, 'PER')

  await jogarLetra(page, 'U', true)
  await expect(page.getByRole('heading', { name: 'Palavra fechada!' })).toBeVisible()
  await page.keyboard.press('Enter')
  await mesa(page, 'vazia')
  await expect(page.getByText('Peru', { exact: true })).toBeVisible()
})

test('pass-and-play: fecho inválido penaliza com a frase do burlador', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Nova partida' }).click()
  const iniciais = page.getByRole('textbox', { name: 'Iniciais do jogador' })
  for (const j of ['CC', 'DD']) {
    await iniciais.fill(j)
    await iniciais.press('Enter')
  }
  await page.getByRole('button', { name: 'Começar' }).click()
  await expect(page.getByRole('heading', { name: /Vez de CC/ })).toBeVisible()

  await jogarLetra(page, 'X', true)
  await expect(page.getByRole('heading', { name: 'Fecho falhado!' })).toBeVisible()
  await expect(page.getByText(/burlador|aprendeste aonde/)).toBeVisible()
  await expect(page.getByText('CC ganha a letra B.')).toBeVisible()
})
