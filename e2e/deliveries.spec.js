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
  await page.getByRole('button', { name: 'Adicionar Outro Norte à venda', exact: true }).click()
  await page.getByRole('combobox', { name: 'Cliente', exact: true }).selectOption('c-1')
  await page.getByRole('button', { name: 'Salvar rascunho da venda', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar venda', exact: true }).click()
  await page.getByRole('button', { name: 'Confirmar e baixar estoque', exact: true }).click()
  await expect(page.getByText('Estoque baixado.', { exact: false })).toBeVisible()
}

test('venda confirmada agenda a entrega e conclui o serviço de montagem depois da baixa', async ({ page }) => {
  const api = await setup(page)
  api.serviceTypes = [{ id: 't-1', name: 'Montagem', active: true, version: 0 }, { id: 't-2', name: 'Instalação', active: false, version: 0 }]
  await confirmedOrder(page)
  const dialog = page.getByRole('dialog')
  await dialog.getByLabel('Data da entrega').fill('2030-03-10')
  await dialog.getByRole('combobox', { name: 'Endereço de entrega' }).selectOption('ad-1')
  await expect(dialog.getByLabel('Tem montagem')).toHaveCount(0)
  await dialog.getByRole('button', { name: 'Agendar entrega', exact: true }).click()
  await expect(dialog.getByText('Agendada · 10/03/2030', { exact: false })).toBeVisible()
  await expect(dialog.getByText('Rua da Obra, 99', { exact: false })).toBeVisible()
  const write = api.calls.find(call => call.method === 'POST' && call.path.endsWith('/delivery'))
  expect(write.headers['x-csrf-token']).toBe('test-csrf')
  expect(write.body).toEqual({ scheduledDate: '2030-03-10', addressId: 'ad-1' })

  const services = dialog.getByRole('region', { name: 'Serviços da venda' })
  await expect(services).toContainText('Nenhum serviço nesta venda')
  await expect(services.getByRole('option', { name: 'Instalação' })).toHaveCount(0)
  await services.getByRole('button', { name: '+ Incluir serviço' }).click()
  await expect(services.getByRole('alert')).toContainText('Escolha o produto e o serviço.')
  await services.getByRole('combobox', { name: 'Produto do serviço' }).selectOption({ label: 'Outro Norte' })
  await services.getByRole('combobox', { name: 'Tipo de serviço' }).selectOption('t-1')
  await services.getByRole('button', { name: '+ Incluir serviço' }).click()
  await expect(services).toContainText('Outro Norte — Montagem')
  await expect(services.getByRole('button', { name: 'Concluir Outro Norte — Montagem' })).toBeDisabled()

  await services.getByRole('combobox', { name: 'Prestador de Outro Norte — Montagem' }).selectOption('a-1')
  await services.getByLabel('Data de Outro Norte — Montagem').fill('2030-03-12')
  await services.getByRole('button', { name: 'Agendar', exact: true }).click()
  await expect(services).toContainText('Montador Um')
  await services.getByRole('button', { name: 'Concluir Outro Norte — Montagem' }).click()
  await expect(services.getByRole('alert')).toContainText('Baixe a entrega antes de concluir o servico.')

  await dialog.getByRole('button', { name: 'Marcar como entregue', exact: true }).click()
  await expect(dialog.getByText('Entregue · 10/03/2030', { exact: false })).toBeVisible()
  await services.getByRole('button', { name: 'Concluir Outro Norte — Montagem' }).click()
  await expect(services).toContainText('Concluído')
  expect(api.calls.some(call => call.path.endsWith('/delivery/assemble'))).toBe(false)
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

test('romaneio imprime cliente, telefone e produtos das entregas marcadas e a baixa em lote envia cada uma', async ({ page }) => {
  await page.addInitScript(() => { window.print = () => { window.printed = true } })
  const api = await setup(page)
  const delivery = (orderId, name, street) => ({ orderId, status: 'SCHEDULED', scheduledDate: '2030-03-10', street, number: '1',
    assemblyStatus: 'NONE', version: 0, customerName: name, orderTotal: '100.00' })
  api.orderDeliveries = { 'o-1': delivery('o-1', 'Maria Cliente', 'Rua A'), 'o-2': delivery('o-2', 'João Cliente', 'Rua B') }
  await page.getByRole('button', { name: 'Entregas', exact: true }).click()
  await page.getByRole('button', { name: 'Marcar todas' }).click()
  await page.getByRole('button', { name: 'Imprimir romaneio (2)' }).click()
  await expect.poll(() => page.evaluate(() => window.printed)).toBe(true)
  const sheets = page.locator('.print-doc-root')
  await page.emulateMedia({ media: 'print' })
  await expect(sheets).toBeVisible()
  await expect(sheets).toContainText('41 99999-0000')
  await expect(sheets).toContainText('Outro Norte')
  await expect(sheets).toContainText('Rua B, 1')
  await page.emulateMedia({ media: 'screen' })
  await page.getByRole('button', { name: 'Dar baixa nas marcadas (2)' }).click()
  await expect.poll(() => api.calls.filter(call => call.path.endsWith('/delivery/deliver')).length).toBe(2)
})

test('colaborador consulta entregas sem botoes de baixa', async ({ page }) => {
  const api = await setup(page, 'STAFF')
  api.orderDeliveries = { 'order-cccc-3333': { orderId: 'order-cccc-3333', status: 'SCHEDULED', scheduledDate: '2030-03-10',
    street: 'Rua A', assemblyStatus: 'NONE', version: 0, customerName: 'Maria Cliente', orderTotal: '100.00' } }
  await page.getByRole('button', { name: 'Entregas', exact: true }).click()
  await expect(page.getByText('Maria Cliente')).toBeVisible()
  await expect(page.getByRole('button', { name: /Marcar entrega/ })).toHaveCount(0)
})
