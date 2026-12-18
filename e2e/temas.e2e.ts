import { expect, test } from '@playwright/test'
import { semSom } from './auxiliares.ts'

test.beforeEach(async ({ page }) => semSom(page))

test('temas: Oceano é o padrão; Arcada e Minimal ficam guardados ao recarregar', async ({
  page,
}) => {
  await page.goto('/')
  const raiz = page.locator('html')
  await expect(raiz).toHaveAttribute('data-tema', 'oceano')
  // Fundo claro do Oceano, com a imagem do início.
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(241, 245, 251)')
  await expect(page.locator('.fundo-inicio img')).toBeAttached()
  await expect(page.locator('footer')).toHaveText('Desenvolvido por Um Programador Qualquer')

  await page.getByRole('button', { name: 'Escolher tema' }).click()
  await page.locator('label', { hasText: 'Arcada' }).click()
  await expect(raiz).toHaveAttribute('data-tema', 'arcada')
  // O menu fecha com a animação de saída e depois desaparece.
  await expect(page.locator('fieldset')).toBeHidden()

  await page.reload()
  await expect(raiz).toHaveAttribute('data-tema', 'arcada')

  await page.getByRole('button', { name: 'Escolher tema' }).click()
  await page.locator('label', { hasText: 'Minimal' }).click()
  await expect(raiz).toHaveAttribute('data-tema', 'minimal')
})
