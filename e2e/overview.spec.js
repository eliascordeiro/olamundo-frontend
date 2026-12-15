import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })
const order = (number, status, customerName, total) => ({ summary: { id: `o-${number}`, number, storeId: 'north', status, total, customerName,
  createdAt: new Date().toISOString(), createdBy: 'user-marina', freight: '0.00', discount: '0.00', salespersonName: null,
  confirmedAt: status === 'CONFIRMED' ? new Date().toISOString() : null, confirmedBy: status === 'CONFIRMED' ? 'user-marina' : null,
  cancelledAt: status === 'CANCELLED' ? new Date().toISOString() : null, cancelledBy: null, cancellationReason: null }, items: [] })

async function setup(page, role = 'OWNER') {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.cashClosings[today] = { day: today, sales: { count: 3, amount: '30000.00' }, cancelled: { count: 0, amount: '0.00' },
    drafts: { count: 2, amount: '500.00' }, receivablesReceived: { count: 1, amount: '200.00' }, payablesPaid: { count: 0, amount: '0.00' },
    payments: [], immediate: '10000.00', cashBalance: '10200.00' }
  api.orders.north = [order(8, 'CONFIRMED', 'Abegail Felix', '10000.00'), order(7, 'CONFIRMED', null, '10000.00'), order(6, 'CANCELLED', 'Elias', '10000.00')]
  api.services = [{ id: 'j-1', orderNumber: 8, productName: 'Cozinha', typeName: 'Montagem', status: 'OPEN', providerId: null, version: 0 },
    { id: 'j-2', orderNumber: 7, productName: 'Armário', typeName: 'Montagem', status: 'OPEN', providerId: 'a-1', version: 0 }]
  api.payables = [{ id: 'p-1', description: 'Aluguel', status: 'OPEN', dueDate: '2020-01-10', amount: '2500.00', installment: 1, installments: 1, version: 0 },
    { id: 'p-2', description: 'Energia', status: 'OPEN', dueDate: '2099-01-10', amount: '300.00', installment: 1, installments: 1, version: 0 }]
  api.receivables = [{ id: 'r-1', status: 'OPEN', dueDate: '2020-02-01', amount: '100.00', version: 0 }]
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Visão geral', exact: true }).click()
  return api
}

test('painel mostra vendas do dia, caixa, pendências e alertas do gerente', async ({ page }) => {
  await setup(page)
  const kpis = page.getByLabel('Indicadores do dia')
  await expect(kpis).toContainText('R$ 30.000,00')
  await expect(kpis).toContainText('3 vendas · ticket médio R$ 10.000,00')
  await expect(kpis).toContainText('R$ 10.200,00')
  await expect(kpis).toContainText('1 sem prestador')
  await expect(kpis.getByRole('button', { name: /^Vencidas/ })).toContainText('1 a pagar · 1 a receber')

  const alerts = page.getByRole('region', { name: 'Atenção hoje' })
  await expect(alerts).toContainText('1 conta a pagar vencida')
  await expect(alerts).toContainText('1 parcela a receber vencida')
  await expect(alerts).toContainText('1 serviço sem prestador')
  await expect(alerts).toContainText('2 rascunhos de venda criados hoje')

  const recent = page.getByRole('region', { name: 'Últimas vendas' })
  await expect(recent).toContainText('Venda nº 8')
  await expect(recent).toContainText('Consumidor final')
  await expect(recent).toContainText('Cancelada')
  await alerts.getByText('1 conta a pagar vencida').click()
  await expect(page.getByRole('heading', { name: 'Contas a pagar' })).toBeVisible()
})

test('clicar numa venda recente abre o detalhe em Vendas', async ({ page }) => {
  await setup(page)
  await page.getByRole('button', { name: 'Abrir venda nº 8' }).click()
  await expect(page.getByRole('dialog')).toBeVisible()
})

test('vendedor vê indicadores operacionais e nenhum valor financeiro', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  await expect(page.getByLabel('Indicadores do dia')).toContainText('Serviços em aberto')
  await expect(page.getByLabel('Indicadores do dia')).not.toContainText('Caixa do dia')
  await expect(page.getByRole('region', { name: 'Últimas vendas' })).toContainText('Venda nº 8')
  expect(api.calls.some(call => call.path.includes('/reports/') || call.path.endsWith('/payables'))).toBe(false)
})
