import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

test('adicionar à venda abre a tela de vendas quando o catálogo devolve preço numérico', async ({ page }) => {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role: 'OWNER' }]
  api.products = { north: [{ id: 'one', name: 'Mesa Teste', sku: 'P1', price: 10000, ncm: null, groupName: null }] }
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Adicionar Mesa Teste à venda' }).click()
  await expect(page.getByRole('heading', { name: 'Vendas', exact: true })).toBeVisible()
  await expect(page.getByText('SKU: P1 · R$ 10.000,00')).toBeVisible()
})
