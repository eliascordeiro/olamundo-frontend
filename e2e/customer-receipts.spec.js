import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page, role = 'MANAGER', receipts = []) {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.customers = [{ id: 'c-1', name: 'Maria Souza' }]
  api.customerReceipts = receipts
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Recibos', exact: true }).click()
  return api
}

test('emite recibo com produtos, abre para impressão e cancela', async ({ page }) => {
  const api = await setup(page)
  await expect(page.getByText('Nenhum recibo nesta página.')).toBeVisible()
  await page.getByRole('button', { name: '+ Novo recibo', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Cliente', { exact: true }).selectOption('c-1')
  await dialog.getByLabel('Valor (R$)').fill('500,00')
  await dialog.getByLabel('Entrega', { exact: true }).selectOption('ENCOMENDA')
  await dialog.getByLabel('Descrição, linha 1').fill('Sinal do sofá')
  await dialog.getByRole('button', { name: '+ Adicionar produto', exact: true }).click()
  await dialog.getByLabel('Descrição do produto 1').fill('Sofá 3 lugares')
  await dialog.getByRole('button', { name: 'Emitir recibo', exact: true }).click()
  await expect(page.getByText('Recibo 1 emitido.')).toBeVisible()
  const create = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/customer-receipts'))
  expect(create.headers['x-csrf-token']).toBe('test-csrf')
  expect(create.body).toMatchObject({ customerId: 'c-1', amount: '500.00', deliveryType: 'ENCOMENDA', paymentMethod: 'DINHEIRO',
    descriptionLines: ['Sinal do sofá'], items: [{ description: 'Sofá 3 lugares', quantity: 1 }] })
  const sheet = page.getByRole('article', { name: 'Recibo 1' })
  await expect(sheet).toContainText('Maria Souza')
  await expect(sheet).toContainText('Sofá 3 lugares')
  await expect(page.getByRole('button', { name: 'Imprimir recibo', exact: true })).toBeVisible()

  await page.getByRole('button', { name: 'Voltar', exact: true }).click()
  await page.getByRole('button', { name: 'Cancelar recibo 1', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar cancelamento', exact: true }).click()
  await expect(page.getByText('Recibo cancelado.')).toBeVisible()
  await page.getByRole('button', { name: 'Ver recibo 1', exact: true }).click()
  await expect(page.getByRole('article', { name: 'Recibo 1' })).toContainText('CANCELADO')
})

test('sem cliente ou com valor inválido o recibo não é enviado', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('button', { name: '+ Novo recibo', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Emitir recibo', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Escolha o cliente')
  await dialog.getByLabel('Cliente', { exact: true }).selectOption('c-1')
  await dialog.getByLabel('Valor (R$)').fill('12,345')
  await dialog.getByRole('button', { name: 'Emitir recibo', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('duas casas decimais')
  expect(api.calls.some(call => call.method === 'POST' && call.path.endsWith('/customer-receipts'))).toBe(false)
})

test('vendedor emite mas não vê o botão de cancelar', async ({ page }) => {
  await setup(page, 'STAFF', [{ id: 'r-1', number: 1, customerName: 'Maria Souza', issueDate: '2030-01-10', amount: '50.00',
    deliveryType: 'NORMAL', paymentMethod: 'CARNE', status: 'ISSUED', version: 0, descriptionLines: [], items: [] }])
  await expect(page.getByRole('button', { name: 'Ver recibo 1', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Cancelar recibo 1', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: '+ Novo recibo', exact: true })).toBeVisible()
})
