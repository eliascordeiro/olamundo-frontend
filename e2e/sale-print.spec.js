import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

const profile = { storeId: 'north', legalName: 'MURIMEL MOVEIS & ELETRO LTDA', cnpj: '08.771.167/0001-68', stateRegistration: '9040189103',
  phone: '(41) 3797 8329', whatsapp: '(41) 99157-9900', email: null, zip: '81050000', street: 'AVENIDA REPUBLICA ARGENTINA',
  number: '4074', complement: null, neighborhood: 'NOVO MUNDO', city: 'CURITIBA', state: 'PR',
  terms: ['GARANTIA LEGAL: 90 DIAS, NOS TERMOS DO CDC.', 'PRODUTOS SOB ENCOMENDA: PRAZO ESTIMADO DE 30 A 45 DIAS ÚTEIS.'], updatedAt: '2030-01-01T10:00:00Z' }

async function setup(page) {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Murimel Novo Mundo', role: 'OWNER' }]
  api.products = { north: [{ id: 'one', name: 'Sofá retrátil 3 lugares cinza', sku: '1.001.0001', price: '1899.90' },
    { id: 'two', name: 'Mesa de jantar 6 cadeiras', sku: '1.002.0007', price: '2450.00' }] }
  api.stock = { 'north/one': 10, 'north/two': 10 }
  api.customers = [{ id: 'c-1', name: 'Maria de Souza', document: '123.456.789-09', phone: '(41) 3333-4444', mobile: '(41) 99999-0000',
    street: 'Rua das Flores', number: '120', complement: 'Apto 31', neighborhood: 'Centro', city: 'Curitiba', state: 'PR', zip: '80010000' }]
  api.salespeople = [{ id: 's-1', name: 'João Vendedor', active: true }]
  api.storeProfile = profile
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  return api
}

test('venda impressa traz cabeçalho da loja, cliente, produtos, totais e termos e só aparece ao imprimir', async ({ page }) => {
  await setup(page)
  for (const name of ['Sofá retrátil 3 lugares cinza', 'Mesa de jantar 6 cadeiras']) {
    await page.getByRole('button', { name: 'Catálogo', exact: true }).click()
    await page.getByRole('button', { name: `Adicionar ${name} à venda`, exact: true }).click()
  }
  await page.getByRole('button', { name: 'Vendas', exact: true }).click()
  await page.getByRole('combobox', { name: 'Cliente', exact: true }).selectOption('c-1')
  await page.getByRole('combobox', { name: 'Vendedor', exact: true }).selectOption('s-1')
  await page.getByLabel('Frete (R$)').fill('150,00')
  await page.getByRole('button', { name: 'Salvar rascunho da venda', exact: true }).click()
  const doc = page.getByRole('article', { name: /Impressão da venda 1/ })
  await expect(doc).toBeHidden()
  await page.emulateMedia({ media: 'print' })
  await expect(doc).toBeVisible()
  await expect(doc).toContainText('Murimel Novo Mundo')
  await expect(doc).toContainText('CNPJ 08.771.167/0001-68')
  await expect(doc).toContainText('AVENIDA REPUBLICA ARGENTINA, 4074')
  await expect(doc).toContainText('Nº 000001')
  await expect(doc).toContainText('Maria de Souza')
  await expect(doc).toContainText('123.456.789-09')
  await expect(doc).toContainText('Rua das Flores, 120')
  await expect(doc).toContainText('Sofá retrátil 3 lugares cinza')
  await expect(doc).toContainText('R$ 4.349,90')
  await expect(doc).toContainText('João Vendedor')
  await expect(doc).toContainText('GARANTIA LEGAL')
  await expect(page.getByRole('heading', { name: 'Nova venda' })).toBeHidden()
  await doc.screenshot({ path: 'test-results/sale-print-preview.png' })
})
