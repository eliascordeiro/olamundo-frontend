import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page, role = 'MANAGER', receipts = []) {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.customers = [{ id: 'c-1', name: 'Maria Souza' }]
  api.products = { north: [{ id: 'one', name: 'Sofá retrátil', sku: '4.001.0001', price: '1899.90' }] }
  api.customerReceipts = receipts
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Recibos', exact: true }).click()
  return api
}

test('emite recibo buscando produto no catálogo, com observações e abre a visualização com 2 vias', async ({ page }) => {
  const api = await setup(page)
  await expect(page.getByText('Nenhum recibo nesta página.')).toBeVisible()
  await page.getByRole('button', { name: '+ Novo recibo', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Cliente', { exact: true }).selectOption('c-1')
  await dialog.getByLabel('Valor (R$)').fill('500,00')
  await dialog.getByLabel('Entrega', { exact: true }).selectOption('ENCOMENDA')
  const search = dialog.getByLabel('Adicionar produto', { exact: true })
  await search.fill('Sofá')
  await search.press('Enter')
  await expect(dialog.getByRole('list', { name: 'Produtos do recibo' })).toContainText('Sofá retrátil')
  await expect(dialog.getByRole('list', { name: 'Produtos do recibo' })).toContainText('4.001.0001')
  await dialog.getByRole('button', { name: 'Aumentar Sofá retrátil' }).click()
  await dialog.getByRole('button', { name: 'Inserir: Pagamento via PIX' }).click()
  await dialog.getByLabel('Combinado com o cliente').fill('Entrega sexta-feira\nPagamento via PIX')
  await expect(dialog.getByText('2 de 4 linhas', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Emitir recibo', exact: true }).click()
  await expect(page.getByText('Recibo 1 emitido.')).toBeVisible()
  const create = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/customer-receipts'))
  expect(create.headers['x-csrf-token']).toBe('test-csrf')
  expect(create.body).toMatchObject({ customerId: 'c-1', amount: '500.00', deliveryType: 'ENCOMENDA', paymentMethod: 'DINHEIRO',
    descriptionLines: ['Entrega sexta-feira', 'Pagamento via PIX'], items: [{ productCode: '4.001.0001', description: 'Sofá retrátil', quantity: 2 }] })
  const sheet = page.getByRole('article', { name: 'Recibo 1', exact: true })
  await expect(sheet).toContainText('Maria Souza')
  await expect(sheet).toContainText('quinhentos reais')
  await expect(sheet).toContainText('Entrega sexta-feira')
  await expect(page.getByRole('button', { name: 'Imprimir 2 vias (cliente e loja)' })).toBeVisible()

  await page.getByRole('button', { name: 'Voltar', exact: true }).click()
  await page.getByRole('button', { name: 'Cancelar recibo 1', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar cancelamento', exact: true }).click()
  await expect(page.getByText('Recibo cancelado.')).toBeVisible()
  await page.getByRole('button', { name: 'Ver recibo 1', exact: true }).click()
  await expect(page.getByRole('article', { name: 'Recibo 1', exact: true })).toContainText('CANCELADO')
})

test('item avulso, texto acima de 4 linhas bloqueia e a impressão em 2 vias mostra as duas cópias', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('button', { name: '+ Novo recibo', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Cliente', { exact: true }).selectOption('c-1')
  await dialog.getByLabel('Valor (R$)').fill('120,00')
  await dialog.getByRole('button', { name: '+ Item que não está no catálogo' }).click()
  await dialog.getByLabel('Descrição do produto 1').fill('Frete especial')
  await dialog.getByLabel('Combinado com o cliente').fill(Array.from({ length: 5 }, (_, index) => `Linha ${index + 1}`).join('\n'))
  await expect(dialog.getByText('5 de 4 linhas', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Emitir recibo', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('até 4')
  expect(api.calls.some(call => call.method === 'POST' && call.path.endsWith('/customer-receipts'))).toBe(false)
  await dialog.getByLabel('Combinado com o cliente').fill('Retirar na loja')
  await dialog.getByRole('button', { name: 'Emitir recibo', exact: true }).click()
  await expect(page.getByText('Recibo 1 emitido.')).toBeVisible()
  await page.evaluate(() => { window.print = () => {} })
  await page.getByRole('button', { name: 'Imprimir 2 vias (cliente e loja)' }).click()
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('article', { name: 'Impressão do recibo 1 — via do cliente' })).toBeVisible()
  await expect(page.getByRole('article', { name: 'Impressão do recibo 1 — via da loja' })).toBeVisible()
  await expect(page.getByRole('article', { name: 'Recibo 1', exact: true })).toBeHidden()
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
