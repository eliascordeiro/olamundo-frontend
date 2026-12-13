import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page, role) {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Dados da loja', exact: true }).click()
  return api
}

test('gerente salva os dados e os termos usados na impressão da venda', async ({ page }) => {
  const api = await setup(page, 'MANAGER')
  const form = page.getByRole('form', { name: 'Dados da loja' })
  await form.getByLabel('Razão social').fill('MURIMEL MOVEIS LTDA')
  await form.getByLabel('CNPJ').fill('08.771.167/0001-68')
  await form.getByLabel('Cidade').fill('Curitiba')
  await form.getByLabel('UF').fill('PR')
  await form.getByLabel('Termos, linha 1').fill('GARANTIA LEGAL: 90 DIAS')
  await form.getByRole('button', { name: 'Salvar dados da loja', exact: true }).click()
  await expect(page.getByText('Dados da loja salvos.')).toBeVisible()
  const save = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/profile'))
  expect(save.headers['x-csrf-token']).toBe('test-csrf')
  expect(save.body).toMatchObject({ legalName: 'MURIMEL MOVEIS LTDA', cnpj: '08.771.167/0001-68', city: 'Curitiba',
    state: 'PR', phone: null, terms: ['GARANTIA LEGAL: 90 DIAS'] })
})

test('vendedor só consulta os dados da loja', async ({ page }) => {
  await setup(page, 'STAFF')
  await expect(page.getByLabel('Razão social')).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Salvar dados da loja', exact: true })).toHaveCount(0)
})
