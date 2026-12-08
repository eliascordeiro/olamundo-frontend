import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page, role = 'MANAGER') {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.suppliers = [{ id: 's-1', name: 'Fábrica de Sofás' }]
  api.products = { north: [
    { id: 'sofa', name: 'Sofá retrátil', sku: '001.0001', price: '1899.90', cost: '1000.00' },
    { id: 'mesa', name: 'Mesa de jantar', sku: '002.0001', price: '899.90' },
  ] }
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Compras', exact: true }).click()
  await page.getByRole('button', { name: 'Pedidos', exact: true }).click()
  return api
}

async function createOrder(page) {
  await page.getByRole('button', { name: '+ Novo pedido', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Fornecedor', { exact: true }).selectOption('s-1')
  await dialog.getByLabel('Previsão de entrega').fill('2030-02-01')
  await dialog.getByLabel('Adicionar produto').fill('Sof')
  await dialog.getByRole('button', { name: 'Adicionar Sofá retrátil ao pedido', exact: true }).click()
  await dialog.getByLabel('Quantidade de Sofá retrátil').fill('10')
  await dialog.getByLabel('Adicionar produto').fill('Mesa')
  await dialog.getByRole('button', { name: 'Adicionar Mesa de jantar ao pedido', exact: true }).click()
  await dialog.getByLabel('Quantidade de Mesa de jantar').fill('4')
  await dialog.getByLabel('Custo unitário de Mesa de jantar (R$)').fill('400')
  await dialog.getByRole('button', { name: 'Criar pedido', exact: true }).click()
  await expect(page.getByText('Pedido nº 1 criado.')).toBeVisible()
}

test('gerente cria pedido, confere o detalhe e depois o recebe em partes pela entrada', async ({ page }) => {
  const api = await setup(page)
  await expect(page.getByText('Nenhum pedido nesta página.')).toBeVisible()
  await createOrder(page)
  const create = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/purchase-orders'))
  expect(create.headers['x-csrf-token']).toBe('test-csrf')
  expect(create.body).toMatchObject({ supplierId: 's-1', expectedDate: '2030-02-01',
    lines: [{ productId: 'sofa', quantity: 10, unitCost: '1000.00' }, { productId: 'mesa', quantity: 4, unitCost: '400.00' }] })
  const list = page.getByRole('list', { name: 'Pedidos de compra' })
  await expect(list.getByText('Pedido nº 1 · Fábrica de Sofás')).toBeVisible()
  await expect(list.getByText('R$ 11.600,00 · Aberto', { exact: false })).toBeVisible()

  await page.getByRole('button', { name: 'Compras', exact: true }).click()
  await page.getByRole('button', { name: 'Entradas', exact: true }).click()
  await page.getByRole('button', { name: '+ Lançar entrada', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Fornecedor', { exact: true }).selectOption('s-1')
  await dialog.getByLabel('Pedido de compra').selectOption({ index: 1 })
  await expect(dialog.getByLabel('Quantidade de Sofá retrátil')).toHaveValue('10')
  await dialog.getByLabel('Quantidade de Sofá retrátil').fill('6')
  await dialog.getByRole('button', { name: 'Remover Mesa de jantar', exact: true }).click()
  await dialog.getByLabel('Número da nota').fill('NF-9')
  await dialog.getByRole('button', { name: 'Lançar entrada', exact: true }).click()
  await expect(page.getByText('Entrada NF NF-9 lançada.')).toBeVisible()
  const receipt = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/goods-receipts'))
  expect(receipt.body.purchaseOrderId).toBe(api.purchaseOrders[0].id)
  expect(receipt.body.lines).toEqual([{ productId: 'sofa', quantity: 6, unitCost: '1000.00' }])

  await page.getByRole('button', { name: 'Pedidos', exact: true }).click()
  await page.getByRole('button', { name: 'Abrir pedido 1', exact: true }).click()
  const detail = page.getByRole('dialog')
  await expect(detail.getByText('Pedido nº 1', { exact: true })).toBeVisible()
  await expect(detail.getByText('Fábrica de Sofás', { exact: true })).toBeVisible()
  await expect(detail.getByText('Recebido em parte', { exact: true })).toBeVisible()
  await expect(detail.getByText('Recebido 6 · pendente 4')).toBeVisible()
  await expect(detail.getByText('há mercadoria recebida', { exact: false })).toBeVisible()
  await expect(detail.getByRole('button', { name: 'Cancelar pedido', exact: true })).toHaveCount(0)
})

test('pedido sem recebimento pode ser cancelado com motivo e validações impedem envio inválido', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('button', { name: '+ Novo pedido', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Criar pedido', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Escolha o fornecedor')
  await dialog.getByLabel('Fornecedor', { exact: true }).selectOption('s-1')
  await dialog.getByLabel('Previsão de entrega').fill('2020-01-01')
  await dialog.getByRole('button', { name: 'Criar pedido', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('passado')
  await dialog.getByLabel('Previsão de entrega').fill('2030-02-01')
  await dialog.getByRole('button', { name: 'Criar pedido', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('ao menos um produto')
  expect(api.calls.filter(call => call.method === 'POST' && call.path.endsWith('/purchase-orders'))).toHaveLength(0)
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: 'Descartar e fechar', exact: true }).click()

  await createOrder(page)
  await page.getByRole('button', { name: 'Abrir pedido 1', exact: true }).click()
  const detail = page.getByRole('dialog')
  await detail.getByRole('button', { name: 'Cancelar pedido', exact: true }).click()
  await detail.getByRole('button', { name: 'Confirmar cancelamento', exact: true }).click()
  await expect(detail.getByRole('alert')).toContainText('motivo')
  await detail.getByLabel('Motivo').fill('Fornecedor sem estoque')
  await detail.getByRole('button', { name: 'Confirmar cancelamento', exact: true }).click()
  await expect(page.getByText('Pedido cancelado.')).toBeVisible()
  expect(api.calls.find(call => call.path.endsWith('/cancel')).body).toEqual({ reason: 'Fornecedor sem estoque' })
  await expect(page.getByRole('list', { name: 'Pedidos de compra' }).getByText('Cancelado', { exact: false })).toBeVisible()
})
