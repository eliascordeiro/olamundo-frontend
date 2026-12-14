import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page, role = 'MANAGER', defaultId = null) {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.products = { north: [{ id: 'two', name: 'Outro Norte', sku: 'P2', price: '100.00' }] }
  api.stock = { 'north/two': 10 }
  api.customers = [{ id: 'c-1', name: 'Maria Cliente' }]
  api.paymentMethods = [
    { id: 'm-pix', name: 'PIX', kind: 'IMMEDIATE', maxInstallments: 1, active: true },
    { id: 'm-carne', name: 'CARNE MURIMEL', kind: 'RECEIVABLE', maxInstallments: 12, active: true },
    { id: 'm-fin', name: 'CARNE LOSANGO', kind: 'FINANCER', maxInstallments: 12, active: true },
    { id: 'm-old', name: 'FORMA ANTIGA', kind: 'CARD', maxInstallments: 1, active: false },
  ].map(method => ({ ...method, defaultMethod: method.id === defaultId }))
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  return api
}

async function draftOrder(page) {
  await page.getByRole('button', { name: 'Catálogo', exact: true }).click()
  await page.getByRole('button', { name: 'Adicionar Outro Norte à venda', exact: true }).click()
  await page.getByRole('combobox', { name: 'Cliente', exact: true }).selectOption('c-1')
  await page.getByRole('button', { name: 'Salvar rascunho da venda', exact: true }).click()
  await expect(page.getByText('Situação:', { exact: false })).toContainText('Rascunho')
}

test('rascunho registra pagamentos, mostra saldo e envia vencimento do carne', async ({ page }) => {
  const api = await setup(page)
  await draftOrder(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('option', { name: 'FORMA ANTIGA' })).toHaveCount(0)
  await expect(dialog.getByLabel('Valor 1 (R$)')).toHaveValue('100,00')
  await dialog.getByRole('combobox', { name: 'Forma de pagamento 1' }).selectOption('m-pix')
  await dialog.getByLabel('Valor 1 (R$)').fill('40,00')
  await expect(dialog.getByText('Falta R$ 60,00.')).toBeVisible()
  await dialog.getByLabel('Valor 1 (R$)').blur()
  await expect(dialog.getByLabel('Valor 1 (R$)')).toHaveValue('40,00')
  await expect(dialog.getByLabel('Valor 2 (R$)')).toHaveValue('60,00')
  await dialog.getByRole('combobox', { name: 'Forma de pagamento 2' }).selectOption('m-carne')
  await dialog.getByLabel('Parcelas 2').fill('3')
  await dialog.getByLabel('Primeiro vencimento 2').fill('2030-01-15')
  await expect(dialog.getByText('Fecha com o total.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Salvar pagamentos', exact: true }).click()
  await expect(dialog.getByText('Pagamentos salvos.', { exact: false })).toBeVisible()
  const write = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/payments'))
  expect(write.headers['x-csrf-token']).toBe('test-csrf')
  expect(write.body.payments).toEqual([
    { methodId: 'm-pix', amount: '40.00', installments: 1 },
    { methodId: 'm-carne', amount: '60.00', installments: 3, firstDueDate: '2030-01-15' },
  ])
})

test('pagamento invalido ou acima do total nao e enviado e carne exige vencimento', async ({ page }) => {
  const api = await setup(page)
  await draftOrder(page)
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('combobox', { name: 'Forma de pagamento 1' }).selectOption('m-carne')
  await dialog.getByLabel('Valor 1 (R$)').fill('50,00')
  await dialog.getByRole('button', { name: 'Salvar pagamentos', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('primeiro vencimento')
  await dialog.getByLabel('Primeiro vencimento 1').fill('2030-01-15')
  await dialog.getByLabel('Valor 1 (R$)').fill('100,01')
  await expect(dialog.getByText('Excede em R$ 0,01.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Salvar pagamentos', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('excede o total')
  await dialog.getByLabel('Valor 1 (R$)').fill('1,001')
  await dialog.getByRole('button', { name: 'Salvar pagamentos', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('até duas casas decimais')
  expect(api.calls.filter(call => call.method === 'POST' && call.path.endsWith('/payments'))).toHaveLength(0)
})

test('contas a receber listam parcelas, destacam vencidas e dao baixa', async ({ page }) => {
  const api = await setup(page)
  api.receivables = [
    { id: 'r-1', customerName: 'Maria Cliente', installment: 1, installments: 2, dueDate: '2020-01-10', amount: '30.00', status: 'OPEN', version: 0 },
    { id: 'r-2', customerName: 'Maria Cliente', installment: 2, installments: 2, dueDate: '2099-02-10', amount: '30.00', status: 'OPEN', version: 0 },
  ]
  await page.getByRole('button', { name: 'Contas a receber', exact: true }).click()
  await expect(page.getByText('Parcela 1/2 · vence em 10/01/2020')).toBeVisible()
  await expect(page.getByText('Vencida')).toHaveCount(1)
  await page.getByRole('button', { name: 'Dar baixa na parcela 1 de Maria Cliente', exact: true }).click()
  await page.getByLabel('Valor recebido (R$)').fill('31,50')
  await page.getByRole('button', { name: 'Confirmar recebimento', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Baixa registrada')
  const write = api.calls.find(call => call.path.endsWith('/receivables/r-1/pay'))
  expect(write.body).toEqual({ version: 0, paidAmount: '31.50' })
  await expect(page.getByText('Parcela 1/2', { exact: false })).toHaveCount(0)
  await page.getByRole('combobox', { name: 'Situação' }).selectOption('PAID')
  await expect(page.getByText('recebido R$ 31,50')).toBeVisible()
})

test('colaborador consulta contas a receber sem botao de baixa', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  api.receivables = [{ id: 'r-1', customerName: 'Maria Cliente', installment: 1, installments: 1, dueDate: '2099-02-10', amount: '30.00', status: 'OPEN', version: 0 }]
  await page.getByRole('button', { name: 'Contas a receber', exact: true }).click()
  await expect(page.getByText('Parcela 1/1', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: /Dar baixa/ })).toHaveCount(0)
})

test('colaborador cria a venda e registra pagamentos, mas nao confirma nem cancela', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  await page.getByRole('button', { name: 'Catálogo', exact: true }).click()
  await page.getByRole('button', { name: 'Adicionar Outro Norte à venda', exact: true }).click()
  await page.getByRole('button', { name: 'Salvar rascunho da venda', exact: true }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByText('Situação:', { exact: false })).toContainText('Rascunho')
  await expect(dialog.getByRole('button', { name: 'Confirmar venda', exact: true })).toHaveCount(0)
  await expect(dialog.getByRole('button', { name: 'Cancelar venda', exact: true })).toHaveCount(0)
  await dialog.getByRole('combobox', { name: 'Forma de pagamento 1' }).selectOption('m-pix')
  await dialog.getByLabel('Valor 1 (R$)').fill('100,00')
  await dialog.getByRole('button', { name: 'Salvar pagamentos', exact: true }).click()
  await expect(dialog.getByText('Pagamentos salvos.', { exact: false })).toBeVisible()
  expect(api.calls.some(call => call.method === 'POST' && call.path.endsWith('/payments'))).toBe(true)
})

test('pagamentos: valor cheio no primeiro, resto no seguinte, botão de restante e aviso de alterações não salvas', async ({ page }) => {
  const api = await setup(page)
  await draftOrder(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByLabel('Valor 1 (R$)')).toHaveValue('100,00')
  await expect(dialog.getByText('Falta R$ 100,00.')).toBeVisible()
  await expect(dialog.getByText('Alterações não salvas')).toHaveCount(0)
  await dialog.getByRole('combobox', { name: 'Forma de pagamento 1' }).selectOption('m-pix')
  await expect(dialog.getByText('Fecha com o total.')).toBeVisible()
  await expect(dialog.getByText('Alterações não salvas')).toBeVisible()

  await dialog.getByLabel('Valor 1 (R$)').fill('30')
  await dialog.getByLabel('Valor 1 (R$)').blur()
  await expect(dialog.getByLabel('Valor 1 (R$)')).toHaveValue('30,00')
  await expect(dialog.getByLabel('Valor 2 (R$)')).toHaveValue('70,00')
  await dialog.getByLabel('Valor 1 (R$)').fill('45,50')
  await dialog.getByLabel('Valor 1 (R$)').blur()
  await expect(dialog.getByLabel('Valor 2 (R$)')).toHaveValue('54,50')

  await dialog.getByLabel('Valor 2 (R$)').fill('20,00')
  await dialog.getByLabel('Valor 2 (R$)').blur()
  await expect(dialog.getByLabel('Valor 3 (R$)')).toHaveValue('34,50')
  await dialog.getByRole('button', { name: 'Remover pagamento 3' }).click()
  await dialog.getByRole('combobox', { name: 'Forma de pagamento 2' }).selectOption('m-carne')
  await dialog.getByRole('button', { name: 'Preencher o restante no pagamento 2' }).click()
  await expect(dialog.getByLabel('Valor 2 (R$)')).toHaveValue('54,50')
  await dialog.getByLabel('Primeiro vencimento 2').fill('2030-01-15')
  await expect(dialog.getByText('Fecha com o total.')).toBeVisible()
  await dialog.getByRole('button', { name: 'Salvar pagamentos', exact: true }).click()
  await expect(dialog.getByText('Pagamentos salvos.', { exact: false })).toBeVisible()
  await expect(dialog.getByText('Alterações não salvas')).toHaveCount(0)
  const write = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/payments'))
  expect(write.body.payments.map(item => item.amount)).toEqual(['45.50', '54.50'])
})

test('primeira linha de pagamento usa a forma padrão da empresa; sem padrão começa sem forma', async ({ page }) => {
  await setup(page, 'MANAGER', 'm-pix')
  await draftOrder(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('combobox', { name: 'Forma de pagamento 1' })).toHaveValue('m-pix')
  await expect(dialog.getByLabel('Valor 1 (R$)')).toHaveValue('100,00')
  await expect(dialog.getByText('Fecha com o total.')).toBeVisible()
})

test('sem forma padrão a primeira linha começa sem forma escolhida', async ({ page }) => {
  await setup(page)
  await draftOrder(page)
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('combobox', { name: 'Forma de pagamento 1' })).toHaveValue('')
  await expect(dialog.getByText('Falta R$ 100,00.')).toBeVisible()
})

test('adicionar pagamento exige a linha atual completa e avisa na própria linha', async ({ page }) => {
  await setup(page)
  await draftOrder(page)
  const dialog = page.getByRole('dialog')
  const add = dialog.getByRole('button', { name: 'Adicionar pagamento', exact: true })
  await add.click()
  await expect(dialog.getByRole('alert')).toContainText('Complete o pagamento 1 antes de adicionar outro.')
  await expect(dialog.getByText('Escolha a forma de pagamento.')).toBeVisible()
  await expect(dialog.getByLabel('Valor 2 (R$)')).toHaveCount(0)

  await dialog.getByRole('combobox', { name: 'Forma de pagamento 1' }).selectOption('m-pix')
  await dialog.getByLabel('Valor 1 (R$)').fill('40')
  await dialog.getByLabel('Valor 1 (R$)').blur()
  await expect(dialog.getByLabel('Valor 2 (R$)')).toHaveValue('60,00')
  await expect(dialog.getByText('Falta R$ 60,00.')).toBeVisible()
  await add.click()
  await expect(dialog.getByRole('alert')).toContainText('Complete o pagamento 2 antes de adicionar outro.')
  await expect(dialog.getByLabel('Valor 3 (R$)')).toHaveCount(0)

  await dialog.getByRole('combobox', { name: 'Forma de pagamento 2' }).selectOption('m-carne')
  await add.click()
  await expect(dialog.getByText('Informe o primeiro vencimento.')).toBeVisible()
  await expect(dialog.getByLabel('Valor 3 (R$)')).toHaveCount(0)
  await dialog.getByLabel('Primeiro vencimento 2').fill('2030-01-15')
  await expect(dialog.getByText('Fecha com o total.')).toBeVisible()
  await add.click()
  await expect(dialog.getByRole('alert')).toContainText('O total da venda já está coberto')
  await expect(dialog.getByLabel('Valor 3 (R$)')).toHaveCount(0)
})
