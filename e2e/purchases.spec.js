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
  api.stock = { 'north/sofa': 5 }
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Compras', exact: true }).click()
  return api
}

test('gerente lança entrada com itens, total e contas a pagar, e confere o detalhe', async ({ page }) => {
  const api = await setup(page)
  await expect(page.getByText('Nenhuma entrada nesta página.')).toBeVisible()
  await page.getByRole('button', { name: '+ Lançar entrada', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Fornecedor', { exact: true }).selectOption('s-1')
  await dialog.getByLabel('Número da nota').fill('NF-100')
  await dialog.getByLabel('Adicionar produto').fill('Sof')
  await dialog.getByRole('button', { name: 'Adicionar Sofá retrátil à entrada', exact: true }).click()
  await dialog.getByLabel('Quantidade de Sofá retrátil').fill('2')
  await expect(dialog.getByLabel('Custo unitário de Sofá retrátil (R$)')).toHaveValue('1000,00')
  await dialog.getByLabel('Custo unitário de Sofá retrátil (R$)').fill('1100,50')
  await dialog.getByLabel('Adicionar produto').fill('Mesa')
  await dialog.getByRole('button', { name: 'Adicionar Mesa de jantar à entrada', exact: true }).click()
  await dialog.getByLabel('Quantidade de Mesa de jantar').fill('3')
  await dialog.getByLabel('Custo unitário de Mesa de jantar (R$)').fill('400')
  await expect(dialog.getByText('Total da nota: R$ 3.401,00')).toBeVisible()
  await dialog.getByLabel('Gerar contas a pagar').check()
  await dialog.getByLabel('Parcelas').fill('2')
  await dialog.getByLabel('Primeiro vencimento').fill('2030-01-15')
  await dialog.getByRole('button', { name: 'Lançar entrada', exact: true }).click()
  await expect(page.getByText('Entrada NF NF-100 lançada.')).toBeVisible()

  const create = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/goods-receipts'))
  expect(create.headers['x-csrf-token']).toBe('test-csrf')
  expect(create.body).toMatchObject({ supplierId: 's-1', documentNumber: 'NF-100',
    lines: [{ productId: 'sofa', quantity: 2, unitCost: '1100.50' }, { productId: 'mesa', quantity: 3, unitCost: '400.00' }],
    payment: { installments: 2, firstDueDate: '2030-01-15' } })
  expect(create.body.requestId).toMatch(/^[0-9a-f-]{36}$/)

  const list = page.getByRole('list', { name: 'Entradas de mercadoria' })
  await expect(list.getByText('NF NF-100 · Fábrica de Sofás')).toBeVisible()
  await expect(list.getByText('R$ 3.401,00 · Lançada', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Abrir NF NF-100', exact: true }).click()
  const detail = page.getByRole('dialog')
  await expect(detail.getByText('2 × R$ 1.100,50 = R$ 2.201,00', { exact: false })).toBeVisible()
  await expect(detail.getByText('Custo: R$ 1.000,00 → R$ 1.100,50', { exact: false })).toBeVisible()
  await expect(detail.getByRole('list', { name: 'Contas a pagar da entrada' }).getByRole('listitem')).toHaveCount(2)
})

test('validações impedem o envio e o cancelamento exige motivo', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('button', { name: '+ Lançar entrada', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Lançar entrada', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Escolha o fornecedor')
  await dialog.getByLabel('Fornecedor', { exact: true }).selectOption('s-1')
  await dialog.getByLabel('Número da nota').fill('NF-7')
  await dialog.getByRole('button', { name: 'Lançar entrada', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('ao menos um produto')
  await dialog.getByLabel('Adicionar produto').fill('Mesa')
  await dialog.getByRole('button', { name: 'Adicionar Mesa de jantar à entrada', exact: true }).click()
  await dialog.getByLabel('Custo unitário de Mesa de jantar (R$)').fill('12,345')
  await dialog.getByRole('button', { name: 'Lançar entrada', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Custo inválido')
  expect(api.calls.filter(call => call.method === 'POST' && call.path.endsWith('/goods-receipts'))).toHaveLength(0)
  await dialog.getByLabel('Custo unitário de Mesa de jantar (R$)').fill('250,00')
  await dialog.getByRole('button', { name: 'Lançar entrada', exact: true }).click()
  await expect(page.getByText('Entrada NF NF-7 lançada.')).toBeVisible()

  await page.getByRole('button', { name: 'Abrir NF NF-7', exact: true }).click()
  const detail = page.getByRole('dialog')
  await detail.getByRole('button', { name: 'Cancelar entrada', exact: true }).click()
  await detail.getByRole('button', { name: 'Confirmar cancelamento', exact: true }).click()
  await expect(detail.getByRole('alert')).toContainText('motivo')
  await detail.getByLabel('Motivo').fill('Nota recusada')
  await detail.getByRole('button', { name: 'Confirmar cancelamento', exact: true }).click()
  await expect(page.getByText('Entrada cancelada.')).toBeVisible()
  const cancel = api.calls.find(call => call.path.endsWith('/cancel'))
  expect(cancel.body).toEqual({ reason: 'Nota recusada' })
  await page.getByLabel('Situação').selectOption('CANCELLED')
  await expect(page.getByRole('list', { name: 'Entradas de mercadoria' }).getByText('Cancelada', { exact: false })).toBeVisible()
})

test('colaborador não acessa compras e nada é consultado', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  await expect(page.getByText('Somente proprietário e gerente', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: '+ Lançar entrada' })).toHaveCount(0)
  expect(api.calls.filter(call => call.path.endsWith('/goods-receipts'))).toHaveLength(0)
})
