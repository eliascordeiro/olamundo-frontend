import { test, expect } from '@playwright/test'
import { marina, mockQueryApi } from './query-api'

test('esqueci a senha pede o link por e-mail sem revelar se a conta existe', async ({ page }) => {
  const api = await mockQueryApi(page)
  await page.goto('/')
  await page.getByRole('button', { name: 'Esqueci minha senha' }).click()
  await expect(page.getByRole('heading', { name: 'Vamos recuperar seu acesso.' })).toBeVisible()
  await expect(page.getByLabel('Senha', { exact: true })).toHaveCount(0)
  await page.getByLabel('E-mail').fill('qualquer@example.com')
  await page.getByRole('button', { name: 'Enviar link por e-mail' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Se existir uma conta com este e-mail' })).toBeVisible()
  expect(api.authCalls).toEqual([{ path: '/api/auth/password/forgot', body: { email: 'qualquer@example.com' } }])
  await page.getByRole('button', { name: /Entrar na conta/ }).click()
  await expect(page.getByLabel('Senha', { exact: true })).toBeVisible()
})

test('link de redefinição valida as senhas, salva e esconde o token da barra de endereço', async ({ page }) => {
  const api = await mockQueryApi(page)
  await page.goto('/?redefinir=tok-123')
  await expect(page).toHaveURL(/\/$/)
  const form = page.getByRole('form', { name: 'Redefinir senha' })
  await form.getByLabel('Nova senha', { exact: true }).fill('uma-senha-bem-longa-1')
  await form.getByLabel('Repita a nova senha').fill('outra-senha-diferente')
  await form.getByRole('button', { name: 'Salvar nova senha' }).click()
  await expect(page.getByRole('alert')).toContainText('As senhas não são iguais.')
  expect(api.authCalls ?? []).toHaveLength(0)

  await form.getByLabel('Repita a nova senha').fill('uma-senha-bem-longa-1')
  await form.getByRole('button', { name: 'Salvar nova senha' }).click()
  await expect(page.getByText('Senha redefinida.')).toBeVisible()
  expect(api.authCalls).toEqual([{ path: '/api/auth/password/reset', body: { token: 'tok-123', password: 'uma-senha-bem-longa-1' } }])
  await page.getByRole('button', { name: /Ir para o login/ }).click()
  await expect(page.getByRole('heading', { name: 'Bom ter você de volta.' })).toBeVisible()
})

test('link de redefinição vencido mostra o erro', async ({ page }) => {
  const api = await mockQueryApi(page)
  api.resetStatus = 400
  await page.goto('/?redefinir=velho')
  await expect(page.getByRole('form', { name: 'Redefinir senha' })).toBeVisible({ timeout: 20000 })
  await page.getByLabel('Nova senha', { exact: true }).fill('uma-senha-bem-longa-1')
  await page.getByLabel('Repita a nova senha').fill('uma-senha-bem-longa-1')
  await page.getByRole('button', { name: 'Salvar nova senha' }).click()
  await expect(page.getByRole('alert')).toContainText('Link inválido ou expirado')
})

test('link de confirmação de e-mail confirma e continua', async ({ page }) => {
  const api = await mockQueryApi(page)
  await page.goto('/?verificar=tok-ver')
  await expect(page.getByText('E-mail confirmado.')).toBeVisible()
  expect(api.authCalls).toEqual([{ path: '/api/auth/email/verify', body: { token: 'tok-ver' } }])
  await page.getByRole('button', { name: /Continuar/ }).click()
  await expect(page.getByRole('heading', { name: 'Bom ter você de volta.' })).toBeVisible()
})

test('link de confirmação inválido mostra erro', async ({ page }) => {
  const api = await mockQueryApi(page)
  api.verifyStatus = 400
  await page.goto('/?verificar=ruim')
  await expect(page.getByText('Não foi possível confirmar.')).toBeVisible()
})

test('aviso de e-mail não confirmado permite reenviar', async ({ page }) => {
  const api = await mockQueryApi(page, { user: { ...marina, emailVerified: false } })
  await page.goto('/')
  const banner = page.getByRole('status').filter({ hasText: 'Confirme seu e-mail' })
  await expect(banner).toBeVisible()
  await banner.getByRole('button', { name: 'Reenviar e-mail' }).click()
  await expect(page.getByText('Enviamos um novo e-mail de confirmação.')).toBeVisible()
  expect(api.authCalls).toEqual([{ path: '/api/auth/email/resend' }])
})

test('usuário com e-mail confirmado não vê o aviso', async ({ page }) => {
  await mockQueryApi(page, { user: { ...marina, emailVerified: true } })
  await page.goto('/')
  await expect(page.getByText('Confirme seu e-mail')).toHaveCount(0)
})
