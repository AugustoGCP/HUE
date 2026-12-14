/**
 * Testes E2E — Segurança do Login
 *
 * Cobre: fluxo de login, erros de credencial, bloqueio por tentativas,
 * proteção CSRF no formulário, redirecionamentos de autenticação e logout.
 *
 * Credenciais de teste: augusto.gcp@tutamail.com / ver SEED_SENHA no .env
 */

const { test, expect } = require('@playwright/test')
require('dotenv').config()

// Senha nunca hardcoded no código-fonte — vem do mesmo SEED_SENHA usado por prisma/seed.js.
const SENHA_TESTE = process.env.SEED_SENHA
if (!SENHA_TESTE) {
  throw new Error('Defina SEED_SENHA no ambiente (.env) antes de rodar os testes e2e.')
}

// ─── Contexto sem autenticação (storageState em branco) ───────────────────────
// Sobrepõe o storageState global (auth.json) para testes que precisam do
// usuário deslogado.

test.describe('Acesso não autenticado', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  test('/dashboard sem sessão redireciona para /login', async ({ page }) => {
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)
  })

  test('/financeiro/contas-bancarias sem sessão redireciona para /login', async ({ page }) => {
    await page.goto('/financeiro/contas-bancarias')
    await expect(page).toHaveURL(/\/login/)
  })

  test('/cadastro/financeiro sem sessão redireciona para /login', async ({ page }) => {
    await page.goto('/cadastro/financeiro')
    await expect(page).toHaveURL(/\/login/)
  })

  test('página de login renderiza campos obrigatórios', async ({ page }) => {
    await page.goto('/login')
    await expect(page.locator('#email')).toBeVisible()
    await expect(page.locator('#senha')).toBeVisible()
    await expect(page.locator('button[type="submit"]')).toBeVisible()
  })

  test('formulário de login contém campo CSRF oculto', async ({ page }) => {
    await page.goto('/login')
    const csrfInput = page.locator('input[name="_csrf"]')
    await expect(csrfInput).toBeAttached()
    const valor = await csrfInput.getAttribute('value')
    expect(valor).toMatch(/^[0-9a-f]{64}$/)
  })

  test('token CSRF do formulário de login é único por sessão', async ({ browser }) => {
    // Dois contextos independentes devem gerar tokens diferentes
    const ctx1  = await browser.newContext()
    const ctx2  = await browser.newContext()
    const page1 = await ctx1.newPage()
    const page2 = await ctx2.newPage()

    await page1.goto('/login')
    await page2.goto('/login')

    const token1 = await page1.locator('input[name="_csrf"]').getAttribute('value')
    const token2 = await page2.locator('input[name="_csrf"]').getAttribute('value')

    expect(token1).not.toBe(token2)

    await ctx1.close()
    await ctx2.close()
  })

  test('login com credenciais inválidas exibe mensagem de erro genérica', async ({ page }) => {
    await page.goto('/login')
    await page.fill('#email', 'nao_existe@hue.local')
    await page.fill('#senha', 'senhaErrada123!')
    await page.click('button[type="submit"]')

    const alerta = page.locator('.alert-danger')
    await expect(alerta).toBeVisible()
    // Mensagem genérica — não deve revelar se o e-mail existe
    await expect(alerta).toContainText(/inválid/i)
    await expect(alerta).not.toContainText(/e-mail não encontrado/i)
    await expect(alerta).not.toContainText(/senha incorreta/i)
  })

  test('login com senha errada decrementa tentativas restantes', async ({ page }) => {
    await page.goto('/login')
    await page.fill('#email', 'augusto.gcp@tutamail.com')
    await page.fill('#senha', 'senhaErrada!')
    await page.click('button[type="submit"]')

    const alerta = page.locator('.alert-danger')
    await expect(alerta).toBeVisible()
    await expect(alerta).toContainText(/tentativa/i)
  })

  test('login com credenciais válidas redireciona para /dashboard', async ({ page }) => {
    await page.goto('/login')
    await page.fill('#email', 'augusto.gcp@tutamail.com')
    await page.fill('#senha', SENHA_TESTE)
    await page.click('button[type="submit"]')
    await expect(page).toHaveURL(/\/dashboard/)
  })

  test('/login com sessão ativa redireciona para /dashboard (já autenticado)', async ({ page }) => {
    // Primeiro faz login
    await page.goto('/login')
    await page.fill('#email', 'augusto.gcp@tutamail.com')
    await page.fill('#senha', SENHA_TESTE)
    await page.click('button[type="submit"]')
    await expect(page).toHaveURL(/\/dashboard/)

    // Tenta acessar /login de novo
    await page.goto('/login')
    await expect(page).toHaveURL(/\/dashboard/)
  })
})

// ─── Contexto autenticado (usa auth.json padrão) ──────────────────────────────

test.describe('Sessão autenticada', () => {
  test('página protegida contém meta tag csrf-token', async ({ page }) => {
    await page.goto('/dashboard')
    const meta = page.locator('meta[name="csrf-token"]')
    await expect(meta).toBeAttached()
    const content = await meta.getAttribute('content')
    expect(content).toMatch(/^[0-9a-f]{64}$/)
  })

  test('/cadastro/financeiro contém meta tag csrf-token', async ({ page }) => {
    await page.goto('/cadastro/financeiro')
    const content = await page.locator('meta[name="csrf-token"]').getAttribute('content')
    expect(content).toMatch(/^[0-9a-f]{64}$/)
  })

  test('AJAX sem token CSRF retorna 403', async ({ page }) => {
    await page.goto('/cadastro/financeiro')

    // Tenta POST sem o header X-CSRF-Token
    const status = await page.evaluate(async () => {
      const res = await fetch('/cadastro/api/bancos', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ nome: 'Banco CSRF Test' })
      })
      return res.status
    })

    expect(status).toBe(403)
  })

  test('AJAX com token CSRF válido não retorna 403', async ({ page }) => {
    await page.goto('/cadastro/financeiro')

    // Usa o token do meta tag (como o frontend real faz)
    const status = await page.evaluate(async () => {
      const token = document.querySelector('meta[name="csrf-token"]').content
      const res   = await fetch('/cadastro/api/bancos', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
        body:    JSON.stringify({ nome: `Banco CSRF Test E2E ${Date.now()}` })
      })
      // Limpa o banco criado (com token válido)
      if (res.ok) {
        const data = await res.json()
        await fetch(`/cadastro/api/bancos/${data.id}`, {
          method: 'DELETE', headers: { 'X-CSRF-Token': token }
        })
        return 201
      }
      return res.status
    })

    expect(status).toBe(201)
  })

})

// ─── Logout (sessão própria — não toca o auth.json global) ───────────────────
// Usa storageState em branco + login explícito para não invalidar a sessão do
// auth.json que os demais arquivos de teste dependem.

test.describe('Logout', () => {
  test.use({ storageState: { cookies: [], origins: [] } })

  async function loginFresh(page) {
    await page.goto('/login')
    await page.fill('#email', 'augusto.gcp@tutamail.com')
    await page.fill('#senha', SENHA_TESTE)
    await page.click('button[type="submit"]')
    await page.waitForURL('**/dashboard')
  }

  test('logout redireciona para /login', async ({ page }) => {
    await loginFresh(page)
    await page.goto('/logout')
    await expect(page).toHaveURL(/\/login/)
  })

  test('após logout /dashboard redireciona para /login', async ({ page }) => {
    await loginFresh(page)
    await page.goto('/logout')
    await expect(page).toHaveURL(/\/login/)

    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login/)
  })
})
