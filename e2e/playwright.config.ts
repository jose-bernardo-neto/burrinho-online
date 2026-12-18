import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { defineConfig, devices } from '@playwright/test'

const PORTA = 4173
const URL_BASE = `http://localhost:${PORTA}`
const emCi = Boolean(process.env.CI)

/**
 * Testes ponta a ponta: o servidor real (com o build da SPA) numa base SQLite
 * temporária. Localmente usa o Chrome instalado; no CI, o Chromium do Playwright.
 */
export default defineConfig({
  testDir: '.',
  testMatch: '*.e2e.ts',
  fullyParallel: false,
  workers: 1,
  retries: emCi ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 7_000 },
  reporter: emCi ? [['github'], ['list']] : 'list',
  use: {
    baseURL: URL_BASE,
    locale: 'pt-PT',
    trace: 'retain-on-failure',
    ...devices['Desktop Chrome'],
    channel: emCi ? undefined : 'chrome',
    viewport: { width: 1280, height: 900 },
  },
  webServer: {
    command: 'bun run build && bun apps/server/src/index.ts',
    cwd: join(import.meta.dirname, '..'),
    url: `${URL_BASE}/api/saude`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NODE_ENV: 'test',
      PORT: String(PORTA),
      DATABASE_PATH: join(mkdtempSync(join(tmpdir(), 'burrinho-e2e-')), 'e2e.db'),
      BETTER_AUTH_URL: URL_BASE,
      // Valor só para testes (não é um segredo real).
      BETTER_AUTH_SECRET: 'segredo-de-teste-e2e-com-mais-de-32-caracteres',
      AUTH_RATE_LIMIT: 'off',
      TRUSTED_ORIGINS: URL_BASE,
    },
  },
})
