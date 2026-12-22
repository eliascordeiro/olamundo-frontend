import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page, role = 'OWNER') {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.reports = {
    'by-day': [
      { day: '2030-03-01', orders: 2, gross: '300.00', discount: '20.00', itemsTotal: '280.00', freight: '10.00', total: '290.00',
        cost: '100.00', margin: '180.00', linesWithoutCost: 1, commission: '5.60' },
      { day: '2030-03-02', orders: 1, gross: '100.00', discount: '0.00', itemsTotal: '100.00', freight: '0.00', total: '100.00',
        cost: '40.00', margin: '60.00', linesWithoutCost: 0, commission: '2.00' },
    ],
    'by-salesperson': [
      { salespersonId: 's-1', name: 'Ana', orders: 2, itemsTotal: '300.00', freight: '10.00', total: '310.00', commission: '6.00' },
      { salespersonId: null, name: null, orders: 1, itemsTotal: '80.00', freight: '0.00', total: '80.00', commission: '1.60' },
    ],
    'commission-detail': [
      { orderId: 'o-1', orderNumber: 12, day: '2030-03-01', salespersonId: 's-1', salespersonName: 'Ana', customerName: 'Maria Souza', sku: '1.001.0001',
        productName: 'Sofá retrátil', quantity: 2, unitPrice: '100.00', discount: '20.00', lineTotal: '180.00', groupName: 'SOFAS',
        commissionRate: '2.00', commissionAmount: '3.60', unitCost: '40.00', markup: '125.00' },
      { orderId: 'o-2', orderNumber: 13, day: '2030-03-02', salespersonId: 's-2', salespersonName: 'Bia', customerName: null, sku: '2.002.0002',
        productName: 'Mesa de jantar', quantity: 1, unitPrice: '100.00', discount: '0.00', lineTotal: '100.00', groupName: 'MESAS',
        commissionRate: '5.00', commissionAmount: '5.00', unitCost: null, markup: null },
    ],
    'commission-by-group': [
      { groupId: 'g-1', groupName: 'SOFAS', lines: 1, quantity: 2, itemsTotal: '180.00', cost: '80.00', linesWithoutCost: 0, markup: '125.00', commission: '3.60' },
      { groupId: 'g-2', groupName: 'MESAS', lines: 1, quantity: 1, itemsTotal: '100.00', cost: '0.00', linesWithoutCost: 1, markup: null, commission: '5.00' },
    ],
    payments: [{ methodName: 'PIX', kind: 'IMMEDIATE', payments: 3, amount: '390.00' }],
    'by-store': [{ storeId: 'north', name: 'Loja Norte', orders: 3, itemsTotal: '380.00', freight: '10.00', total: '390.00', commission: '7.60' }],
  }
  api.salespeople = [{ id: 's-1', name: 'Ana', active: true }, { id: 's-2', name: 'Bia', active: true }]
  api.commissionRates = [
    { groupId: 'g-1', groupName: 'SOFAS', groupRate: '2.00', storeRate: null, effectiveRate: '2.00' },
    { groupId: 'g-2', groupName: 'MESAS', groupRate: '1.00', storeRate: '5.00', effectiveRate: '5.00' },
  ]
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Relatórios', exact: true }).click()
  return api
}

test('vendas por dia mostram totais somados e avisam margem sem custo', async ({ page }) => {
  const api = await setup(page)
  const table = page.getByRole('table')
  await expect(table.getByRole('cell', { name: '01/03/2030' })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'R$ 280,00' }).first()).toBeVisible()
  await expect(table.getByRole('cell', { name: 'R$ 380,00' })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'R$ 390,00' })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'R$ 7,60' })).toBeVisible()
  await expect(page.getByTitle('Há itens sem custo cadastrado', { exact: false })).toHaveCount(1)
  const call = api.calls.find(item => item.path.endsWith('/reports/by-day'))
  expect(call.url).toMatch(/from=\d{4}-\d{2}-01&to=\d{4}-\d{2}-\d{2}/)
})

test('outros relatorios trocam a tabela e enviam o periodo escolhido', async ({ page }) => {
  const api = await setup(page)
  await page.getByLabel('De', { exact: true }).fill('2030-03-01')
  await page.getByLabel('Até', { exact: true }).fill('2030-03-31')
  await page.getByRole('combobox', { name: 'Relatório' }).selectOption('by-salesperson')
  await expect(page.getByRole('cell', { name: 'Ana' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Sem vendedor' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'R$ 7,60' })).toBeVisible()
  expect(api.calls.some(item => item.url.includes('/reports/by-salesperson?from=2030-03-01&to=2030-03-31'))).toBe(true)
  await page.getByRole('combobox', { name: 'Relatório' }).selectOption('payments')
  await expect(page.getByRole('cell', { name: 'PIX' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Relatório' }).selectOption('by-store')
  await expect(page.getByRole('cell', { name: 'Loja Norte' })).toBeVisible()
})

test('taxas de comissao: salvar a da loja e voltar para a do grupo', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('combobox', { name: 'Relatório' }).selectOption('rates')
  await page.getByLabel('Taxa da loja para SOFAS (%)').fill('3,5')
  await page.getByRole('button', { name: 'Salvar taxa de SOFAS' }).click()
  await expect(page.getByRole('status').first()).toContainText('Taxa atualizada')
  const write = api.calls.find(item => item.method === 'POST' && item.path.endsWith('/commission-rates/g-1'))
  expect(write.body).toEqual({ commission: '3.5' })
  expect(write.headers['x-csrf-token']).toBe('test-csrf')
  await page.getByRole('button', { name: 'Usar a taxa do grupo MESAS' }).click()
  await expect.poll(() => api.calls.find(item => item.path.endsWith('/commission-rates/g-2'))?.body).toEqual({ commission: null })
  await page.getByLabel('Taxa da loja para SOFAS (%)').fill('100,5')
  await page.getByRole('button', { name: 'Salvar taxa de SOFAS' }).click()
  await expect(page.getByRole('alert')).toContainText('de 0 a 100')
})

test('gerente nao ve relatorio entre lojas e colaborador so ve aviso', async ({ page }) => {
  await setup(page, 'MANAGER')
  await expect(page.getByRole('option', { name: 'Vendas por loja (todas as lojas)' })).toHaveCount(0)
  await page.getByLabel('Loja ativa').selectOption('north')
})

test('gráfico soma as vendas por mês e o balanço usa a tabela calculada no servidor', async ({ page }) => {
  await setup(page)
  await page.route('**/api/stores/north/reports/tables/stock-balance**', route => route.fulfill({ json: {
    columns: [{ label: 'Código', type: 'text' }, { label: 'Saldo', type: 'number' }, { label: 'Saldo a custo', type: 'money' }],
    rows: [['S1', 3, '120.00']], totals: [null, 3, '120.00'], note: null,
  } }))
  await page.getByRole('combobox', { name: 'Relatório' }).selectOption('chart')
  await page.getByLabel('Ano').fill('2030')
  const chart = page.getByRole('figure', { name: 'Vendas por mês de 2030' })
  await expect(chart.getByRole('listitem').nth(2)).toContainText('R$ 390,00')
  await page.getByRole('combobox', { name: 'Relatório' }).selectOption('stock-balance')
  await expect(page.getByRole('table')).toContainText('R$ 120,00')
  await expect(page.getByRole('table').getByRole('row').last()).toContainText('Total')
})

test('colaborador nao consulta relatorios', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  await expect(page.getByText('disponíveis para proprietários e gerentes', { exact: false })).toBeVisible()
  expect(api.calls.some(item => item.path.includes('/reports/'))).toBe(false)
})

test('comissão detalhada e resumida por grupo seguem o legado: base com desconto, MK e filtro por vendedor', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('combobox', { name: 'Relatório' }).selectOption('commission-detail')
  const table = page.getByRole('table')
  await expect(table.getByRole('cell', { name: '#12' })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'Consumidor final' })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'R$ 180,00' })).toBeVisible()
  await expect(table.getByRole('cell', { name: '125,00%' })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'R$ 8,60' })).toBeVisible()

  await page.getByRole('combobox', { name: /^Vendedor/ }).selectOption('s-1')
  await expect(table.getByRole('cell', { name: '#13' })).toHaveCount(0)
  expect(api.calls.some(item => item.url.includes('/reports/commission-detail') && item.url.includes('salespersonId=s-1'))).toBe(true)

  await page.getByRole('combobox', { name: 'Relatório' }).selectOption('commission-by-group')
  await expect(table.getByRole('cell', { name: 'SOFAS' })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'R$ 3,60' }).first()).toBeVisible()
  await expect(page.getByTitle('Há itens sem custo cadastrado', { exact: false })).toHaveCount(1)
})
