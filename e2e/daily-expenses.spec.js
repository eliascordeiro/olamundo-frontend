import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page, role = 'MANAGER') {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Despesas diárias', exact: true }).click()
  return api
}

test('gerente lança despesas, vê o total do dia e cancela uma', async ({ page }) => {
  const api = await setup(page)
  await expect(page.getByText('Nenhuma despesa neste dia.')).toBeVisible()
  const form = page.getByRole('form', { name: 'Lançar despesa' })
  await form.getByLabel('Descrição').fill('Almoço')
  await form.getByLabel('Valor (R$)').fill('35,50')
  await form.getByRole('button', { name: 'Lançar', exact: true }).click()
  await expect(page.getByText('Despesa lançada.')).toBeVisible()
  await form.getByLabel('Descrição').fill('Táxi')
  await form.getByLabel('Valor (R$)').fill('10,00')
  await form.getByRole('button', { name: 'Lançar', exact: true }).click()
  const list = page.getByRole('list', { name: 'Despesas do dia' })
  await expect(list.getByRole('listitem')).toHaveCount(2)
  await expect(page.getByLabel('Total do dia')).toContainText('45,50')
  const create = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/daily-expenses'))
  expect(create.headers['x-csrf-token']).toBe('test-csrf')
  expect(create.body).toMatchObject({ description: 'Almoço', amount: '35.50' })
  expect(create.body.requestId).toMatch(/^[0-9a-f-]{36}$/)

  await page.getByRole('button', { name: 'Cancelar despesa Almoço', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar cancelamento', exact: true }).click()
  await expect(page.getByText('Despesa cancelada.')).toBeVisible()
  await expect(page.getByLabel('Total do dia')).toContainText('10,00')
  expect(api.calls.find(call => call.path.endsWith('/cancel')).body).toEqual({ version: 0 })
})

test('valor inválido não é enviado e vendedor não acessa as despesas', async ({ page }) => {
  const api = await setup(page)
  const form = page.getByRole('form', { name: 'Lançar despesa' })
  await form.getByLabel('Descrição').fill('Café')
  await form.getByLabel('Valor (R$)').fill('1,005')
  await form.getByRole('button', { name: 'Lançar', exact: true }).click()
  await expect(form.getByRole('alert')).toContainText('duas casas decimais')
  expect(api.calls.some(call => call.method === 'POST' && call.path.endsWith('/daily-expenses'))).toBe(false)
})

test('vendedor vê apenas o aviso de acesso', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  await expect(page.getByText('Somente proprietário e gerente consultam e lançam as despesas diárias.')).toBeVisible()
  expect(api.calls.some(call => call.path.includes('/daily-expenses'))).toBe(false)
})
