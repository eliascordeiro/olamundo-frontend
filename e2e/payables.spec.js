import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page, role = 'MANAGER') {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.suppliers = [{ id: 's-1', name: 'Fábrica de Sofás' }, { id: 's-2', name: 'Eletro Brasil' }]
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Contas a pagar', exact: true }).click()
  return api
}

test('gerente lança compra parcelada, consulta em aberto e dá baixa com juros', async ({ page }) => {
  const api = await setup(page)
  await expect(page.getByText('Nenhuma conta nesta página.')).toBeVisible()
  await page.getByRole('button', { name: '+ Lançar conta', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Fornecedor', { exact: true }).selectOption('s-1')
  await dialog.getByLabel('Descrição').fill('Compra de sofás')
  await dialog.getByLabel('Documento').fill('NF-100')
  await dialog.getByLabel('Valor total (R$)').fill('100,00')
  await dialog.getByLabel('Parcelas').fill('3')
  await dialog.getByLabel('Primeiro vencimento').fill('2030-01-15')
  await dialog.getByRole('button', { name: 'Lançar conta', exact: true }).click()
  await expect(page.getByText('3 parcelas lançadas.')).toBeVisible()
  const create = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/payables'))
  expect(create.headers['x-csrf-token']).toBe('test-csrf')
  expect(create.body).toMatchObject({ supplierId: 's-1', description: 'Compra de sofás', documentNumber: 'NF-100',
    total: '100.00', installments: 3, firstDueDate: '2030-01-15', paidNow: false })
  expect(create.body.requestId).toMatch(/^[0-9a-f-]{36}$/)

  const list = page.getByRole('list', { name: 'Contas a pagar' })
  await expect(list.getByRole('listitem')).toHaveCount(3)
  await expect(list.getByText('R$ 33,34 · Em aberto').first()).toBeVisible()
  await expect(list.getByText('Parcela 3/3 · vence em 15/03/2030', { exact: false })).toBeVisible()

  await page.getByRole('button', { name: 'Dar baixa em Compra de sofás parcela 1', exact: true }).click()
  await page.getByLabel('Valor pago (R$)').fill('35,00')
  await page.getByRole('button', { name: 'Confirmar pagamento', exact: true }).click()
  await expect(page.getByText('Baixa registrada com sucesso.')).toBeVisible()
  await expect(list.getByRole('listitem')).toHaveCount(2)
  const pay = api.calls.find(call => call.path.endsWith('/pay'))
  expect(pay.body).toEqual({ version: 0, paidAmount: '35.00' })

  await page.getByLabel('Situação').selectOption('PAID')
  await expect(list.getByText('pago R$ 35,00', { exact: false })).toBeVisible()
})

test('despesa já paga, cancelamento e valores inválidos não são enviados', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('button', { name: '+ Lançar conta', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Descrição').fill('Conta de luz')
  await dialog.getByLabel('Valor total (R$)').fill('12,345')
  await dialog.getByLabel('Primeiro vencimento').fill('2030-02-10')
  await dialog.getByRole('button', { name: 'Lançar conta', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('duas casas decimais')
  await dialog.getByLabel('Valor total (R$)').fill('80,00')
  await dialog.getByLabel('Parcelas').fill('2')
  await dialog.getByLabel('Já foi paga').check()
  await dialog.getByRole('button', { name: 'Lançar conta', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('parcela única')
  expect(api.calls.filter(call => call.method === 'POST' && call.path.endsWith('/payables'))).toHaveLength(0)

  await dialog.getByLabel('Parcelas').fill('1')
  await dialog.getByRole('button', { name: 'Lançar conta', exact: true }).click()
  await expect(page.getByText('Conta lançada.')).toBeVisible()
  await expect(page.getByText('Nenhuma conta nesta página.')).toBeVisible()

  await page.getByRole('button', { name: '+ Lançar conta', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Descrição').fill('Aluguel')
  await page.getByRole('dialog').getByLabel('Valor total (R$)').fill('2500')
  await page.getByRole('dialog').getByLabel('Primeiro vencimento').fill('2030-02-05')
  await page.getByRole('dialog').getByRole('button', { name: 'Lançar conta', exact: true }).click()
  await page.getByRole('button', { name: 'Cancelar Aluguel parcela 1', exact: true }).click()
  await expect(page.getByText('Conta cancelada.')).toBeVisible()
  await page.getByLabel('Situação').selectOption('')
  await expect(page.getByRole('list', { name: 'Contas a pagar' }).getByRole('listitem')).toHaveCount(2)
  await page.getByLabel('Buscar conta').fill('alug')
  await expect(page.getByRole('list', { name: 'Contas a pagar' }).getByRole('listitem')).toHaveCount(1)
  await expect(page.getByRole('list', { name: 'Contas a pagar' }).getByText('Cancelada', { exact: false })).toBeVisible()
})

test('colaborador não acessa contas a pagar e nada é consultado', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  await expect(page.getByText('Somente proprietário e gerente', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: '+ Lançar conta' })).toHaveCount(0)
  expect(api.calls.filter(call => call.path.endsWith('/payables'))).toHaveLength(0)
})
