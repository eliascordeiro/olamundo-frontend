import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page) {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role: 'OWNER' }, { id: 'south', name: 'DEPOSITO', role: 'OWNER' }]
  api.products = {
    north: [{ id: 'one', name: 'BASE MESA NEW CEVAL RUBI 160', sku: '70040056', price: '19.90' },
      { id: 'two', name: 'BASE MESA OUTRA', sku: '70040057', price: '29.90' }],
    south: [],
  }
  const created = []
  await page.route('**/api/stores/north/transfers**', async route => {
    const request = route.request()
    if (request.method() === 'POST') {
      created.push(request.postDataJSON())
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 't1', number: 1, status: 'POSTED' }) })
    }
    return route.fulfill({ contentType: 'application/json', body: JSON.stringify({ content: [
      { id: 't1', number: 7, fromStoreId: 'north', fromStoreName: 'Loja Norte', toStoreId: 'south', toStoreName: 'DEPOSITO', transferDate: '2026-12-08', status: 'POSTED' },
      { id: 't2', number: 6, fromStoreId: 'south', fromStoreName: 'DEPOSITO', toStoreId: 'north', toStoreName: 'Loja Norte', transferDate: '2026-12-07', status: 'CANCELLED' },
    ], page: 0, size: 20, hasNext: false }) })
  })
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Transferências', exact: true }).click()
  return created
}

test('monta e envia transferência com busca, quantidade e total', async ({ page }) => {
  const created = await setup(page)
  await expect(page.getByRole('list', { name: 'Transferências' })).toContainText('Enviada')
  await page.getByRole('button', { name: '+ Nova transferência' }).click()
  await page.getByLabel('Loja de destino').selectOption('south')
  await page.getByPlaceholder(/Digite o nome/).fill('base')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Aumentar BASE MESA NEW CEVAL RUBI 160' }).click()
  await expect(page.getByLabel('Quantidade de BASE MESA NEW CEVAL RUBI 160')).toHaveValue('2')
  await expect(page.getByText('2 unidades')).toBeVisible()
  await page.getByRole('button', { name: 'Transferir', exact: true }).click()
  await expect.poll(() => created.length).toBe(1)
  expect(created[0]).toMatchObject({ toStoreId: 'south', lines: [{ productId: 'one', quantity: 2 }] })
})
