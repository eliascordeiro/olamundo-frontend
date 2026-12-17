import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

async function setup(page) {
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role: 'MANAGER' }]
  api.products = { north: [{ id: 'two', name: 'Outro Norte', sku: 'P2', price: '19.90' }] }
  api.stock = { 'north/two': 10 }
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  await page.getByRole('button', { name: 'Vendas', exact: true }).click()
  return api
}

test('leitor de pistola: soma a quantidade, avisa código desconhecido e guarda a preferência de som', async ({ page }) => {
  await setup(page)
  const search = page.getByLabel('Adicionar produto', { exact: true })
  await search.fill('P2')
  await search.press('Enter')
  await expect(page.getByLabel('Quantidade de Outro Norte', { exact: true })).toHaveValue('1')
  await expect(search).toBeFocused()
  await expect(search).toHaveValue('')
  await search.fill('P2')
  await search.press('Enter')
  await expect(page.getByLabel('Quantidade de Outro Norte', { exact: true })).toHaveValue('2')

  await search.fill('999999')
  await search.press('Enter')
  await expect(page.getByRole('alert').filter({ hasText: 'Código “999999” não encontrado' })).toBeVisible()
  await expect(page.getByLabel('Quantidade de Outro Norte', { exact: true })).toHaveValue('2')
  await search.fill('P2')
  await expect(page.getByRole('alert').filter({ hasText: 'não encontrado' })).toHaveCount(0)

  const sound = page.getByRole('button', { name: 'Som da leitura' })
  await expect(sound).toHaveText('Som: ligado')
  await sound.click()
  await expect(sound).toHaveText('Som: desligado')
  expect(await page.evaluate(() => window.localStorage.getItem('nexo.scan-sound'))).toBe('0')
})

test('leitor por câmera lê o código e inclui o produto', async ({ page }) => {
  await page.addInitScript(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 320
    canvas.height = 240
    const context = canvas.getContext('2d')
    window.setInterval(() => { context.fillStyle = '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0'); context.fillRect(0, 0, 320, 240) }, 100)
    navigator.mediaDevices.getUserMedia = async () => canvas.captureStream(5)
    window.BarcodeDetector = class { async detect() { return [{ rawValue: 'P2' }] } }
  })
  await setup(page)
  await page.getByRole('button', { name: 'Ler código com a câmera' }).click()
  await expect(page.getByLabel('Quantidade de Outro Norte', { exact: true })).toHaveValue('1')
  await expect(page.getByRole('dialog', { name: 'Ler código' })).toHaveCount(0)
})

test('sem permissão da câmera mostra a orientação', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('negado', 'NotAllowedError') }
  })
  await setup(page)
  await page.getByRole('button', { name: 'Ler código com a câmera' }).click()
  await expect(page.getByRole('dialog', { name: 'Ler código' }).getByRole('alert')).toContainText('Permita o uso da câmera')
})
