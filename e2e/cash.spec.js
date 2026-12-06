import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' })

async function setup(page, role = 'MANAGER') {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.cashClosings[today()] = {
    day: today(),
    sales: { count: 3, amount: '300.00' }, cancelled: { count: 1, amount: '100.00' }, drafts: { count: 2, amount: '250.50' },
    receivablesReceived: { count: 1, amount: '30.00' }, payablesPaid: { count: 1, amount: '500.00' },
    payments: [
      { methodName: 'PIX', kind: 'IMMEDIATE', payments: 2, amount: '140.00' },
      { methodName: 'CARTAO', kind: 'CARD', payments: 1, amount: '100.00' },
      { methodName: 'CARNE', kind: 'RECEIVABLE', payments: 1, amount: '60.00' },
    ],
    immediate: '140.00', cashBalance: '-330.00',
  }
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Caixa do dia', exact: true }).click()
  return api
}

test('gerente vê o fechamento do dia com saldo, formas de pagamento e troca de data', async ({ page }) => {
  const api = await setup(page)
  const cards = page.getByRole('list', { name: 'Resumo do dia' })
  await expect(cards.getByText('R$ 300,00')).toBeVisible()
  await expect(cards.getByText('3 vendas')).toBeVisible()
  await expect(cards.getByText('R$ 140,00')).toBeVisible()
  await expect(cards.getByText('R$ 500,00')).toBeVisible()
  await expect(cards.getByText('R$ -330,00')).toBeVisible()
  await expect(cards.getByText('1 venda', { exact: true }).first()).toBeVisible()
  await expect(cards.getByText('R$ 250,50')).toBeVisible()
  const table = page.getByRole('table', { name: 'Formas de pagamento do dia' })
  await expect(table.getByRole('row', { name: /PIX À vista 2 R\$ 140,00/ })).toBeVisible()
  await expect(table.getByRole('row', { name: /CARTAO Cartão 1 R\$ 100,00/ })).toBeVisible()
  await expect(table.getByRole('row', { name: /Total 4 R\$ 300,00/ })).toBeVisible()

  await page.getByLabel('Dia', { exact: true }).fill('2030-01-02'.replace('2030', String(new Date().getFullYear() - 1)))
  await expect(page.getByText('Nenhuma venda confirmada neste dia.')).toBeVisible()
  await expect(page.getByRole('list', { name: 'Resumo do dia' }).getByText('R$ 0,00').first()).toBeVisible()
  const dates = api.calls.filter(call => call.path.endsWith('/cash-closing')).map(call => new URL(call.url).searchParams.get('date'))
  expect(dates[0]).toBe(today())
  expect(dates.at(-1)).toBe(`${new Date().getFullYear() - 1}-01-02`)
})

test('colaborador não acessa o caixa do dia e nada é consultado', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  await expect(page.getByText('disponível para proprietários e gerentes', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Imprimir fechamento' })).toHaveCount(0)
  expect(api.calls.filter(call => call.path.endsWith('/cash-closing'))).toHaveLength(0)
})
