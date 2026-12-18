import { expect, type Page, test } from '@playwright/test'
import { semSom } from './auxiliares.ts'

test.beforeEach(async ({ page }) => semSom(page))

test('PWA: manifest válido, service worker ativo e página offline sem rede', async ({
  page,
  context,
}) => {
  await page.goto('/')

  const href = await page.locator('link[rel="manifest"]').getAttribute('href')
  expect(href).toBe('/manifest.webmanifest')
  const manifest = await (await page.request.get(href as string)).json()
  expect(manifest).toMatchObject({
    name: 'Burrinho Online',
    display: 'standalone',
    start_url: '/?origem=app',
  })
  const tamanhos = manifest.icons.map(
    (i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`,
  )
  expect(tamanhos).toEqual(
    expect.arrayContaining(['192x192:any', '512x512:any', '512x512:maskable']),
  )
  for (const icone of manifest.icons) {
    expect((await page.request.get(icone.src)).status()).toBe(200)
  }

  // O service worker regista-se e passa a controlar a página.
  const estado = await page.evaluate(
    async () => (await navigator.serviceWorker.ready).active?.state,
  )
  expect(estado).toBe('activated')
  await page.reload()
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true)

  // Sem rede, as páginas caem na página offline (o jogo precisa do servidor).
  await context.setOffline(true)
  await page.goto('/uma-pagina-que-nunca-foi-aberta')
  await expect(page.getByRole('heading', { name: 'Estás sem internet' })).toBeVisible()
  await context.setOffline(false)
  await page.getByRole('link', { name: 'Tentar outra vez' }).click()
  await expect(page.getByRole('button', { name: 'Nova partida' })).toBeVisible()
})

test.describe('telemóvel', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true })

  const semScrollHorizontal = async (page: Page) =>
    expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(375)

  test('início, configuração e jogo cabem no ecrã sem deslizar para o lado', async ({ page }) => {
    await page.goto('/')
    await expect(page.getByRole('button', { name: 'Nova partida' })).toBeVisible()
    await semScrollHorizontal(page)

    await page.getByRole('button', { name: 'Nova partida' }).click()
    const iniciais = page.getByRole('textbox', { name: 'Iniciais do jogador' })
    for (const j of ['AA', 'BB', 'CC']) {
      await iniciais.fill(j)
      await iniciais.press('Enter')
    }
    await semScrollHorizontal(page)

    await page.getByRole('button', { name: 'Começar' }).tap()
    await expect(page.getByRole('heading', { name: /Vez de AA/ })).toBeVisible()
    await semScrollHorizontal(page)

    // Joga com o teclado do ecrã (toque).
    await page.getByRole('button', { name: 'P', exact: true }).tap()
    await page.getByRole('button', { name: 'Jogar' }).tap()
    await expect(page.getByRole('region', { name: 'Mesa: P' })).toBeVisible()
    await semScrollHorizontal(page)
  })

  test('o seletor de tema abre por cima de tudo e muda o tema', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('button', { name: 'Escolher tema' }).tap()
    const arcada = page.locator('label', { hasText: 'Arcada' })
    // Visível e tocável (nada por cima dele): o toque tem de chegar à opção.
    await expect(arcada).toBeInViewport()
    await arcada.tap()
    await expect(page.locator('html')).toHaveAttribute('data-tema', 'arcada')
    await expect(page.locator('.menu-temas')).toBeHidden()
  })
})
