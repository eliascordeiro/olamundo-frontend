import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

const job = (patch = {}) => ({ id: 'j-1', storeId: 'north', orderId: 'o-1', orderNumber: 12, customerName: 'Maria Souza', productId: 'p-1',
  sku: 'GR-6', productName: 'Guarda-roupa 6 portas', quantity: 2, typeId: 't-1', typeName: 'Montagem', status: 'OPEN', providerId: null,
  providerName: null, scheduledDate: null, completedAt: null, baseAmount: null, commissionRate: null, commissionAmount: null, version: 0, ...patch })

async function setup(page, role = 'MANAGER') {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role }]
  api.assemblers = [{ id: 'a-1', name: 'Eliel', phone: null, active: true, version: 0 }]
  api.serviceTypes = [{ id: 't-1', name: 'Montagem', active: true, version: 0 }]
  api.serviceRates = [{ groupId: 'g-1', groupName: 'CONVENCIONAL', discount: '32.00', commission: '6.50' }]
  api.serviceProducts = [{ productId: 'p-1', sku: 'GR-6', name: 'Guarda-roupa 6 portas', groupName: 'CONVENCIONAL', enabled: false }]
  api.services = [job()]
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Serviços', exact: true }).click()
  return api
}

test('agenda o prestador, conclui o serviço e vê a comissão congelada', async ({ page }) => {
  const api = await setup(page)
  const list = page.getByRole('list', { name: 'Serviços' })
  await expect(list).toContainText('Montagem · Guarda-roupa 6 portas')
  await expect(page.getByRole('button', { name: 'Concluir Montagem de Guarda-roupa 6 portas' })).toBeDisabled()
  await page.getByRole('button', { name: 'Agendar Montagem de Guarda-roupa 6 portas' }).click()
  await page.getByRole('combobox', { name: 'Prestador', exact: true }).selectOption('a-1')
  await page.getByLabel('Data').fill('2030-03-10')
  await page.getByRole('button', { name: 'Salvar', exact: true }).click()
  await expect(page.getByText('Serviço agendado.')).toBeVisible()
  expect(api.calls.find(call => call.path.endsWith('/assign')).body).toEqual({ version: 0, providerId: 'a-1', scheduledDate: '2030-03-10' })
  await expect(list).toContainText('Prestador: Eliel')

  await page.getByRole('button', { name: 'Concluir Montagem de Guarda-roupa 6 portas' }).click()
  await page.getByRole('button', { name: 'Confirmar conclusão', exact: true }).click()
  await expect(page.getByText('Serviço concluído.')).toBeVisible()
  await page.getByRole('combobox', { name: 'Situação' }).selectOption('DONE')
  await expect(page.getByRole('list', { name: 'Serviços' })).toContainText('comissão 6.50% = R$ 88,40')
})

test('configura regra do grupo, marca produto e consulta o relatório de comissões', async ({ page }) => {
  const api = await setup(page)
  api.services = [job({ status: 'DONE', providerId: 'a-1', providerName: 'Eliel', completedAt: '2030-03-05T15:00:00Z', baseAmount: '1360.00',
    commissionRate: '6.50', commissionAmount: '88.40', version: 3 })]
  await page.getByRole('button', { name: 'Configuração', exact: true }).click()
  await page.getByLabel('Comissão de CONVENCIONAL (%)').fill('7,5')
  await page.getByRole('button', { name: 'Salvar regra de CONVENCIONAL' }).click()
  await expect(page.getByText('Regra salva.', { exact: false })).toBeVisible()
  expect(api.calls.find(call => call.path.endsWith('/rates/g-1')).body).toEqual({ discount: '32.00', commission: '7.5' })
  await page.getByLabel('Montagem em Guarda-roupa 6 portas').click()
  await expect.poll(() => api.calls.find(call => call.path.endsWith('/products/p-1'))?.body).toEqual({ enabled: true })
  await expect(page.getByLabel('Montagem em Guarda-roupa 6 portas')).toBeChecked()

  await page.getByRole('button', { name: 'Comissões', exact: true }).click()
  await expect(page.getByRole('cell', { name: 'R$ 88,40' }).first()).toBeVisible()
  await expect(page.getByRole('cell', { name: 'Eliel' }).first()).toBeVisible()
})

test('vendedor consulta os serviços mas não agenda nem configura', async ({ page }) => {
  await setup(page, 'STAFF')
  await expect(page.getByRole('list', { name: 'Serviços' })).toContainText('Guarda-roupa 6 portas')
  await expect(page.getByRole('button', { name: 'Agendar Montagem de Guarda-roupa 6 portas' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Configuração', exact: true })).toHaveCount(0)
})
