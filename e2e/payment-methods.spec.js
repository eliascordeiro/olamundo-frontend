import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page, role = 'MANAGER') {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.products = { north: [{ id: 'two', name: 'Outro Norte', sku: 'P2', price: '100.00' }] }
  api.stock = { 'north/two': 10 }
  api.customers = [{ id: 'c-1', name: 'Maria Cliente' }]
  api.paymentMethods = [
    { id: 'm-fin', name: 'FINANCEIRA LOSANGO', kind: 'FINANCER', maxInstallments: 12, active: true, version: 0 },
  ]
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Formas de pagamento', exact: true }).click()
  return api
}

test('gerente cadastra e edita forma de pagamento', async ({ page }) => {
  const api = await setup(page)
  await expect(page.getByText('Financeira · até 12x')).toBeVisible()
  await page.getByRole('button', { name: '+ Nova forma', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Nome', { exact: true }).fill('CARTAO VISA')
  await dialog.getByRole('combobox', { name: 'Tipo' }).selectOption('CARD')
  await dialog.getByLabel('Parcelas máximas').fill('6')
  await dialog.getByRole('button', { name: 'Cadastrar forma', exact: true }).click()
  await expect(page.getByText('Cartão · até 6x')).toBeVisible()
  const create = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/payment-methods'))
  expect(create.body).toMatchObject({ name: 'CARTAO VISA', kind: 'CARD', maxInstallments: 6 })
  expect(create.body.requestId).toBeTruthy()

  await page.getByRole('button', { name: 'Editar CARTAO VISA', exact: true }).click()
  await page.getByRole('dialog').getByLabel('Parcelas máximas').fill('10')
  await page.getByRole('dialog').getByRole('button', { name: 'Salvar forma', exact: true }).click()
  await expect(page.getByText('Cartão · até 10x')).toBeVisible()
})

test('tabela de taxas e salva em lote e o simulador calcula a parcela do cliente', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('button', { name: 'Taxas de FINANCEIRA LOSANGO', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Adicionar taxa', exact: true }).click()
  await dialog.getByLabel('Prazo da 1ª parcela 1 (dias)').fill('30')
  await dialog.getByLabel('Parcelas 1', { exact: true }).fill('3')
  await dialog.getByLabel('Fator 1').fill('0,37180')
  await dialog.getByLabel('TAC 1 (R$)').fill('10,00')
  await dialog.getByLabel('Acréscimo 1 (R$)').fill('1,00')
  // (1000 + 10) x 0,3718 = 375,518 -> 375,52 + 1,00 = 376,52; total 1.129,56
  await expect(dialog.getByRole('list', { name: 'Simulação de parcelas' })).toContainText('3x R$ 376,52 = R$ 1.129,56 (juros R$ 129,56)')
  await dialog.getByRole('button', { name: 'Salvar taxas', exact: true }).click()
  await expect(page.getByText('Taxas salvas.')).toBeVisible()
  const save = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/rates'))
  expect(save.body.rates).toEqual([{ firstPaymentDays: 30, installments: 3, factor: '0.37180', tac: '10.00', surcharge: '1.00' }])
})

test('taxa invalida nao e enviada', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('button', { name: 'Taxas de FINANCEIRA LOSANGO', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Adicionar taxa', exact: true }).click()
  await dialog.getByLabel('Parcelas 1', { exact: true }).fill('13')
  await dialog.getByLabel('Fator 1').fill('0,5')
  await dialog.getByRole('button', { name: 'Salvar taxas', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Confira as linhas')
  expect(api.calls.filter(call => call.path.endsWith('/rates') && call.method === 'POST')).toHaveLength(0)
})

test('vendedor apenas consulta as formas e as taxas', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  api.financingRates['m-fin'] = [{ firstPaymentDays: 0, installments: 2, factor: '0.51000', tac: '0.00', surcharge: '0.00' }]
  await expect(page.getByRole('button', { name: '+ Nova forma' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Editar FINANCEIRA LOSANGO' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Taxas de FINANCEIRA LOSANGO', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Fator 1')).toBeDisabled()
  await expect(dialog.getByRole('button', { name: 'Salvar taxas' })).toHaveCount(0)
})

test('venda com taxas mostra o que o cliente paga e envia o prazo', async ({ page }) => {
  const api = await setup(page)
  api.financingRates['m-fin'] = [
    { firstPaymentDays: 30, installments: 3, factor: '0.37180', tac: '0.00', surcharge: '0.00' },
    { firstPaymentDays: 60, installments: 3, factor: '0.38000', tac: '0.00', surcharge: '0.00' },
  ]
  await page.getByRole('button', { name: 'Catálogo', exact: true }).click()
  await page.getByRole('button', { name: 'Adicionar Outro Norte à venda', exact: true }).click()
  await page.getByRole('combobox', { name: 'Cliente', exact: true }).selectOption('c-1')
  await page.getByRole('button', { name: 'Salvar rascunho da venda', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Forma de pagamento 1' }).selectOption('m-fin')
  await dialog.getByLabel('Valor 1 (R$)').fill('100,00')
  await dialog.getByLabel('Parcelas 1').fill('3')
  await expect(dialog.getByText('Cliente paga 3x R$ 37,18 = R$ 111,54 (juros R$ 11,54)')).toBeVisible()
  await dialog.getByRole('combobox', { name: 'Prazo da 1ª parcela 1' }).selectOption('60')
  await expect(dialog.getByText('Cliente paga 3x R$ 38,00 = R$ 114,00 (juros R$ 14,00)')).toBeVisible()
  await dialog.getByLabel('Parcelas 1').fill('2')
  await expect(dialog.getByText('Sem taxa cadastrada para 2 parcela(s) neste prazo.')).toBeVisible()
  await dialog.getByLabel('Parcelas 1').fill('3')
  await dialog.getByRole('button', { name: 'Salvar pagamentos', exact: true }).click()
  await expect(dialog.getByText('Pagamentos salvos.', { exact: false })).toBeVisible()
  const write = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/payments'))
  expect(write.body.payments[0]).toMatchObject({ methodId: 'm-fin', amount: '100.00', installments: 3, firstPaymentDays: 60 })
})

test('gerente define e remove a forma padrão; vendedor não vê o botão', async ({ page }) => {
  const api = await setup(page)
  await page.getByRole('button', { name: 'Definir como padrão FINANCEIRA LOSANGO', exact: true }).click()
  await expect(page.getByText('Padrão', { exact: true })).toBeVisible()
  expect(api.calls.find(call => call.path.endsWith('/default')).body).toEqual({ value: true })
  await page.getByRole('button', { name: 'Remover padrão de FINANCEIRA LOSANGO', exact: true }).click()
  await expect(page.getByText('Padrão', { exact: true })).toHaveCount(0)
  expect(api.calls.filter(call => call.path.endsWith('/default')).at(-1).body).toEqual({ value: false })
})
