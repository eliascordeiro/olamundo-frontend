import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page) {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role: 'OWNER' }]
  api.products = { north: [
    { id: 'one', name: 'Sofá retrátil', sku: '4.001.0001', price: '1899.90' },
    { id: 'two', name: 'Sofá cama', sku: '4.001.0002', price: '2100.00' },
    { id: 'three', name: 'Mesa de jantar', sku: '2.002.0007', price: '2450.00' }] }
  api.stock = { 'north/one': 10, 'north/two': 10, 'north/three': 10 }
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  return api
}

test('F2 leva ao campo de busca de produto da venda de qualquer tela', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: 'Relatórios', exact: true }).click()
  await page.keyboard.press('F2')
  await expect(page.getByRole('heading', { name: 'Vendas', exact: true }).first()).toBeVisible()
  await expect(page.getByLabel('Adicionar produto', { exact: true })).toBeFocused()
})

test('setas escolhem o produto, Enter adiciona e o foco continua na busca', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: 'Vendas', exact: true }).click()
  const search = page.getByLabel('Adicionar produto', { exact: true })
  await search.fill('Sof')
  await expect(page.getByRole('list', { name: 'Produtos encontrados' }).getByRole('listitem')).toHaveCount(2)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('list', { name: 'Itens da venda' })).toContainText('Sofá cama')
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('')
})

test('código exato do leitor tem prioridade e Enter rápido espera a resposta', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: 'Vendas', exact: true }).click()
  const search = page.getByLabel('Adicionar produto', { exact: true })
  await search.fill('4.001.0002')
  await search.press('Enter')
  await expect(page.getByRole('list', { name: 'Itens da venda' })).toContainText('Sofá cama')
  await expect(page.getByRole('list', { name: 'Itens da venda' })).not.toContainText('Sofá retrátil')
})

test('F9 salva o rascunho da venda', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('button', { name: 'Vendas', exact: true }).click()
  await page.getByLabel('Adicionar produto', { exact: true }).fill('Mesa')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('list', { name: 'Itens da venda' })).toContainText('Mesa de jantar')
  await page.keyboard.press('F9')
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(api.calls.some(call => call.method === 'POST' && call.path.endsWith('/orders'))).toBe(true)
})

test('Ctrl+K abre a paleta, filtra sem acento e Enter navega', async ({ page }) => {
  await setup(page)
  await page.keyboard.press('Control+k')
  const dialog = page.getByRole('dialog', { name: 'Ir para' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Buscar tela').fill('servico')
  await expect(dialog.getByRole('list', { name: 'Telas' }).getByRole('listitem')).toHaveCount(1)
  await page.keyboard.press('Enter')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { name: 'Serviços', exact: true })).toBeVisible()
})

test('? mostra a ajuda, / foca a busca da tela e Esc fecha', async ({ page }) => {
  await setup(page)
  await page.keyboard.press('?')
  const help = page.getByRole('dialog', { name: 'Atalhos do teclado' })
  await expect(help).toBeVisible()
  await expect(help).toContainText('Salvar o rascunho da venda')
  await page.keyboard.press('Escape')
  await expect(help).toHaveCount(0)
  await page.keyboard.press('/')
  await expect(page.locator('main input[type="search"]').first()).toBeFocused()
})
