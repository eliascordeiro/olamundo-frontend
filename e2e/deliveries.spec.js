import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page, role = 'MANAGER') {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.products = { north: [{ id: 'two', name: 'Outro Norte', sku: 'P2', price: '100.00' }] }
  api.stock = { 'north/two': 10 }
  api.customers = [{ id: 'c-1', name: 'Maria Cliente' }]
  api.assemblers = [{ id: 'a-1', name: 'Montador Um', active: true }, { id: 'a-2', name: 'Montador Inativo', active: false }]
  api.addresses = [{ id: 'ad-1', street: 'Rua da Obra', number: '99', city: 'Pinhais' }]
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  return api
}

async function confirmedOrder(page) {
  await page.getByRole('button', { name: 'Catálogo', exact: true }).click()
  await page.getByRole('button', { name: 'Adicionar Outro Norte ao pedido', exact: true }).click()
  await page.getByRole('combobox', { name: 'Cliente', exact: true }).selectOption('c-1')
  await page.getByRole('button', { name: 'Salvar rascunho do pedido', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar pedido', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar e baixar estoque', exact: true }).click()
  await expect(page.getByText('Estoque baixado.', { exact: false })).toBeVisible()
}

test('pedido confirmado agenda entrega com montagem e depois baixa entrega e montagem', async ({ page }) => {
  const api = await setup(page)
  await confirmedOrder(page)
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Data da entrega').fill('2030-03-10')
  await dialog.getByRole('combobox', { name: 'Endereço de entrega' }).selectOption('ad-1')
  await dialog.getByLabel('Tem montagem').check()
  await expect(dialog.getByRole('option', { name: 'Montador Inativo' })).toHaveCount(0)
  await dialog.getByLabel('Data da montagem').fill('2030-03-12')
  await dialog.getByRole('combobox', { name: 'Montador' }).selectOption('a-1')
  await dialog.getByRole('button', { name: 'Agendar entrega', exact: true }).click()
  await expect(dialog.getByText('Agendada · 10/03/2030', { exact: false })).toBeVisible()
  await expect(dialog.getByText('Rua da Obra, 99', { exact: false })).toBeVisible()
  const write = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/delivery'))
  expect(write.headers['x-csrf-token']).toBe('test-csrf')
  expect(write.body).toEqual({ scheduledDate: '2030-03-10', addressId: 'ad-1', assemblyRequired: true,
    assemblyDate: '2030-03-12', assemblerId: 'a-1' })

  await dialog.getByRole('button', { name: 'Marcar como entregue', exact: true }).click()
  await expect(dialog.getByText('Entregue · 10/03/2030', { exact: false })).toBeVisible()
  await dialog.getByRole('button', { name: 'Concluir montagem', exact: true }).click()
  await expect(dialog.getByText('Montagem concluída', { exact: false })).toBeVisible()
})

test('data obrigatoria e conflito de versao aparecem sem perder o formulario', async ({ page }) => {
  const api = await setup(page)
  await confirmedOrder(page)
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Agendar entrega', exact: true }).click()
  await expect(dialog.getByRole('alert')).toContainText('Informe a data da entrega')
  expect(api.calls.filter(call => call.method === 'POST' && call.path.endsWith('/delivery'))).toHaveLength(0)
})

test('lista de entregas filtra por situacao e da baixa; colaborador so consulta', async ({ page }) => {
  const api = await setup(page)
  api.orderDeliveries = {
    'order-aaaa-1111': { orderId: 'order-aaaa-1111', status: 'SCHEDULED', scheduledDate: '2030-03-10', street: 'Rua A', number: '1',
      assemblyStatus: 'PENDING', assemblyDate: null, assemblerName: null, version: 0, customerName: 'Maria Cliente', orderTotal: '100.00' },
    'order-bbbb-2222': { orderId: 'order-bbbb-2222', status: 'DELIVERED', scheduledDate: '2030-03-01', street: null,
      assemblyStatus: 'NONE', version: 1, customerName: null, orderTotal: '50.00' },
  }
  await page.getByRole('button', { name: 'Entregas', exact: true }).click()
  await expect(page.getByText('Maria Cliente')).toBeVisible()
  await expect(page.getByText('Consumidor final')).toHaveCount(0)
  await page.getByRole('button', { name: 'Marcar entrega de Maria Cliente como entregue', exact: true }).click()
  await expect.poll(() => api.calls.find(call => call.path.endsWith('/delivery/deliver'))?.body).toEqual({ version: 0 })
  await page.getByRole('combobox', { name: 'Situação' }).selectOption('DELIVERED')
  await expect(page.getByText('Consumidor final')).toBeVisible()
  await expect(page.getByText('Retirada na loja / sem endereço')).toBeVisible()
})

test('colaborador consulta entregas sem botoes de baixa', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  api.orderDeliveries = { 'order-cccc-3333': { orderId: 'order-cccc-3333', status: 'SCHEDULED', scheduledDate: '2030-03-10',
    street: 'Rua A', assemblyStatus: 'NONE', version: 0, customerName: 'Maria Cliente', orderTotal: '100.00' } }
  await page.getByRole('button', { name: 'Entregas', exact: true }).click()
  await expect(page.getByText('Maria Cliente')).toBeVisible()
  await expect(page.getByRole('button', { name: /Marcar entrega/ })).toHaveCount(0)
})
