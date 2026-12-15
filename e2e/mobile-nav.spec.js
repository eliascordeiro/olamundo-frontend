import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

test('menu móvel: rótulos sem sobreposição e item ativo visível', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  const api = await mockQueryApi(page, { user: marina })
  api.stores = [{ id: 'north', name: 'Loja Norte', role: 'OWNER' }]
  await page.goto('/')
  await page.getByLabel('Loja ativa').selectOption('north')
  const boxes = await page.locator('.workspace-nav-button').evaluateAll(els => els.map(e => {
    const r = e.getBoundingClientRect()
    return { left: r.left, right: r.right, clipped: e.scrollWidth > e.clientWidth }
  }))
  for (let i = 1; i < boxes.length; i++) expect(boxes[i].left).toBeGreaterThanOrEqual(boxes[i - 1].right)
  expect(boxes.some(b => b.clipped)).toBe(false)

  const services = page.getByRole('button', { name: 'Serviços', exact: true })
  await services.click()
  await expect(services).toHaveAttribute('aria-current', 'page')
  await expect.poll(() => services.evaluate(e => {
    const r = e.getBoundingClientRect()
    return r.left >= 0 && r.right <= window.innerWidth
  })).toBe(true)
})
