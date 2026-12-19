import { type Browser, expect, type Page, test } from '@playwright/test'
import { emailUnico, jogarLetra, mesa, registar, semSom } from './auxiliares.ts'

async function novaPagina(browser: Browser): Promise<Page> {
  // Cada contexto tem os seus cookies: é como outro dispositivo.
  const contexto = await browser.newContext()
  const page = await contexto.newPage()
  await semSom(page)
  return page
}

test('online: anfitrião cria sala, convidado entra pelo link e jogam por turnos', async ({
  browser,
}) => {
  const anfitriao = await novaPagina(browser)
  const convidado = await novaPagina(browser)

  // ── Anfitrião: conta + sala ──
  await anfitriao.goto('/')
  await anfitriao.getByRole('button', { name: 'Criar sala' }).click()
  await expect(anfitriao.getByText('Para criar uma sala precisas de uma conta.')).toBeVisible()
  await registar(anfitriao, 'Anfitrião E2E', emailUnico('anfitriao'))
  // O link de confirmação traz de volta ao início, já com conta.
  await anfitriao.getByRole('button', { name: 'Criar sala' }).click()
  await anfitriao.getByRole('textbox', { name: 'As tuas iniciais' }).fill('an')
  await anfitriao.getByRole('button', { name: 'Criar sala' }).click()

  await expect(anfitriao.getByRole('heading', { name: 'Sala de espera' })).toBeVisible()
  const link = await anfitriao.getByRole('textbox', { name: 'Link de convite' }).inputValue()
  expect(link).toMatch(/\/s\/[A-Z2-9]{6}$/)
  // O tema escolhido aparece na sala de espera…
  const temaSala = anfitriao.getByTestId('tema-sala')
  await expect(temaSala).toContainText(/Vamos jogar com\s*(Países|Animais|Frutas)/i)
  const nomeTema = ((await temaSala.textContent()) ?? '').match(/Países|Animais|Frutas/i)?.[0] ?? ''

  // ── Convidado: sem conta, pelo link ──
  await convidado.goto(link)
  await expect(convidado.getByText(/Sala de AN/)).toBeVisible()
  // …e o convidado vê-o antes de entrar.
  await expect(convidado.getByTestId('tema-sala')).toContainText(nomeTema)
  await convidado.getByRole('textbox', { name: 'As tuas iniciais' }).fill('cv')
  await convidado.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(convidado.getByText('À espera que o anfitrião comece…')).toBeVisible()

  // O lobby do anfitrião atualiza ao vivo.
  const jogadores = anfitriao.getByTestId('jogadores-sala')
  await expect(jogadores).toContainText('CV')
  await expect(jogadores).toContainText('convidado')

  await anfitriao.getByRole('button', { name: 'Começar partida' }).click()

  // ── Turnos ──
  await expect(anfitriao.getByRole('heading', { name: 'É a tua vez!' })).toBeVisible()
  await expect(convidado.getByRole('heading', { name: /Vez de AN/ })).toBeVisible()

  // Fora da vez, o teclado do convidado não faz nada.
  await convidado.keyboard.press('Z')
  await convidado.keyboard.press('Enter')
  await mesa(anfitriao, 'vazia')

  await jogarLetra(anfitriao, 'B')
  await mesa(convidado, 'B')
  await expect(convidado.getByRole('heading', { name: 'É a tua vez!' })).toBeVisible()
  await jogarLetra(convidado, 'R')
  await mesa(anfitriao, 'BR')

  // ── Interrogação: só o interrogado responde ──
  await anfitriao.getByRole('button', { name: 'Interrogar' }).click()
  await expect(anfitriao.getByText('À espera da resposta de CV…')).toBeVisible()
  const resposta = convidado.getByRole('textbox', { name: 'Palavra completa' })
  await resposta.fill('Brasil')
  await resposta.press('Enter')

  for (const p of [anfitriao, convidado]) {
    await expect(p.getByRole('heading', { name: 'Não estava a mentir!' })).toBeVisible()
    await expect(p.getByText('AN ganha a letra B.')).toBeVisible()
  }

  // Qualquer jogador continua; a próxima palavra começa no anfitrião (quem desconfiou mal
  // é penalizado e quem respondeu bem não começa: o motor decide e ambos veem o mesmo).
  await convidado.getByRole('button', { name: 'Continuar' }).click()
  await mesa(anfitriao, 'vazia')
  await mesa(convidado, 'vazia')
  await expect(anfitriao.getByText('Brasil', { exact: true })).toBeVisible()
})

test('online: código errado mostra erro e sala em jogo não aceita mais gente', async ({
  browser,
}) => {
  const anfitriao = await novaPagina(browser)
  await anfitriao.goto('/')
  await anfitriao.getByRole('button', { name: 'Entrar', exact: true }).click()
  await registar(anfitriao, 'Outro anfitrião', emailUnico('outro'))
  await anfitriao.getByRole('button', { name: 'Criar sala' }).click()
  await anfitriao.getByRole('textbox', { name: 'As tuas iniciais' }).fill('ot')
  await anfitriao.getByRole('button', { name: 'Criar sala' }).click()
  const codigo = (await anfitriao.getByTestId('codigo-sala').innerText()).replace(/\s/g, '')

  const curioso = await novaPagina(browser)
  await curioso.goto('/')
  await curioso.getByRole('button', { name: 'Entrar com código' }).click()
  await curioso.getByRole('textbox', { name: 'Código da sala' }).fill('ZZZZZZ')
  await expect(curioso.getByText('Essa sala não existe (ou já fechou).')).toBeVisible()

  const segundo = await novaPagina(browser)
  await segundo.goto(`/s/${codigo}`)
  await segundo.getByRole('textbox', { name: 'As tuas iniciais' }).fill('sg')
  await segundo.getByRole('button', { name: 'Entrar', exact: true }).click()
  await anfitriao.getByRole('button', { name: 'Começar partida' }).click()
  // Só depois de a partida arrancar (o lobby do anfitrião desaparece).
  await expect(anfitriao.getByRole('heading', { name: 'Sala de espera' })).toBeHidden()

  await curioso.getByRole('textbox', { name: 'Código da sala' }).fill(codigo)
  await expect(curioso.getByText(/já começou/)).toBeVisible()
  await expect(curioso.getByRole('button', { name: 'Entrar', exact: true })).toBeDisabled()
})

test('as minhas salas: o anfitrião vê as salas abertas, volta a entrar e encerra', async ({
  browser,
}) => {
  const anfitriao = await novaPagina(browser)
  await anfitriao.goto('/')
  await anfitriao.getByRole('button', { name: 'Entrar', exact: true }).click()
  await registar(anfitriao, 'Gestor de salas', emailUnico('gestor'))
  await anfitriao.getByRole('button', { name: 'Criar sala' }).click()
  await anfitriao.getByRole('textbox', { name: 'As tuas iniciais' }).fill('gs')
  await anfitriao.getByRole('button', { name: 'Criar sala' }).click()
  const codigo = (await anfitriao.getByTestId('codigo-sala').innerText()).replace(/\s/g, '')

  // Volta ao início sem sair da sala; o menu do nome leva às salas.
  await anfitriao.goto('/')
  await anfitriao.getByRole('button', { name: 'Menu de Gestor de salas' }).click()
  await anfitriao.getByRole('menuitem', { name: /As minhas salas/ }).click()
  const lista = anfitriao.getByTestId('minhas-salas')
  await expect(lista).toContainText(codigo)
  await expect(lista).toContainText('À espera')

  // Entrar leva de volta ao lobby.
  await lista.getByRole('button', { name: 'Entrar' }).click()
  await expect(anfitriao.getByRole('heading', { name: 'Sala de espera' })).toBeVisible()

  await anfitriao.goto('/')
  await anfitriao.getByRole('button', { name: 'Menu de Gestor de salas' }).click()
  await anfitriao.getByRole('menuitem', { name: /As minhas salas/ }).click()
  await anfitriao.getByRole('button', { name: `Encerrar a sala ${codigo}` }).click()
  await anfitriao
    .getByRole('dialog', { name: 'Encerrar sala' })
    .getByRole('button', { name: 'Encerrar' })
    .click()
  await expect(anfitriao.getByText('Não tens nenhuma sala aberta.')).toBeVisible()

  // A sala deixou de existir para quem tenta entrar.
  const outro = await novaPagina(browser)
  await outro.goto(`/s/${codigo}`)
  await expect(outro.getByText('Essa sala não existe (ou já fechou).')).toBeVisible()
})
