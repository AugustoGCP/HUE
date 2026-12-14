/**
 * Testes E2E — CRUD de Receitas
 * Requer servidor rodando em http://localhost:3000 (webServer no playwright.config.js)
 * Credenciais de teste: augusto.gcp@tutamail.com / ver SEED_SENHA no .env
 */

const { test, expect } = require('@playwright/test')
require('dotenv').config()

// Senha nunca hardcoded no código-fonte — vem do mesmo SEED_SENHA usado por prisma/seed.js.
const SENHA_TESTE = process.env.SEED_SENHA
if (!SENHA_TESTE) {
  throw new Error('Defina SEED_SENHA no ambiente (.env) antes de rodar os testes e2e.')
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function login(page) {
  await page.goto('/login')
  await page.fill('#email', 'augusto.gcp@tutamail.com')
  await page.fill('#senha', SENHA_TESTE)
  await page.click('button[type="submit"]')
  await page.waitForURL('**/dashboard')
}

async function irParaReceitas(page) {
  await page.goto('/cadastro/financeiro')
  // Aguarda a página carregar (tab Bancos ativa por padrão)
  await page.waitForSelector('#formBanco')
  // Ativa a tab Receitas
  await page.click('button[data-bs-target="#receitas"]')
  // Aguarda o formulário de receitas ficar visível
  await page.waitForSelector('#formReceita', { state: 'visible' })
}

/**
 * Cria uma receita via form, confirma alerta de sucesso e recarrega a página.
 * Aplica filtro no DataTable para isolar a linha.
 * Retorna a descrição criada.
 */
async function criarReceita(page, descricao, { valor = '1.000,00', bancoIndex = 1, recorrencia = 'MENSAL', dia = 5 } = {}) {
  await page.fill('#inputDescricaoReceita', descricao)
  await page.fill('#inputValorReceita', valor)
  await page.selectOption('#selectBancoReceita', { index: bancoIndex })
  await page.selectOption('#selectRecorrenciaReceita', recorrencia)
  await page.fill('#inputDiaReceita', String(dia))
  await page.click('#formReceita button[type="submit"]')
  await expect(page.locator('#toastHue')).toContainText('sucesso')
  // Recarrega via SSR para garantir visibilidade sem depender de paginação dinâmica
  await irParaReceitas(page)
  // Filtra na DataTable para isolar a linha
  await page.fill('#receitasSearch', descricao)
  return descricao
}

/**
 * Remove uma receita pelo nome usando a API diretamente via fetch no contexto do browser.
 */
async function deletarReceitaPorDescricao(page, descricao) {
  await page.evaluate(async (desc) => {
    const rows = [...document.querySelectorAll('#tableReceitas tbody tr')]
    const row  = rows.find(r => r.textContent.includes(desc))
    if (!row) return
    const btn = row.querySelector('.btn-excluir-receita')
    if (!btn) return
    const id = btn.dataset.id
    if (!id) return
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || ''
    await fetch(`/cadastro/api/receitas/${id}`, {
      method: 'DELETE', headers: { 'X-CSRF-Token': csrfToken }
    })
  }, descricao)
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

test.describe('CRUD Receitas', () => {
  const receitasParaLimpar = []
  let bancoDeSuporte = null  // banco criado no beforeAll para o select funcionar

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: 'tests/e2e/auth.json' })
    const page    = await context.newPage()
    await page.goto('/cadastro/financeiro')
    const dados = await page.evaluate(async () => {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content || ''
      const res  = await fetch('/cadastro/api/bancos', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body:    JSON.stringify({ nome: 'Banco Suporte Receitas E2E' })
      })
      return res.json()
    })
    bancoDeSuporte = dados
    await context.close()
  })

  test.afterAll(async ({ browser }) => {
    if (!bancoDeSuporte?.id) return
    const context = await browser.newContext({ storageState: 'tests/e2e/auth.json' })
    const page    = await context.newPage()
    await page.goto('/cadastro/financeiro')
    await page.evaluate(async (id) => {
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content || ''
      await fetch(`/cadastro/api/bancos/${id}`, {
        method: 'DELETE', headers: { 'X-CSRF-Token': csrf }
      })
    }, bancoDeSuporte.id)
    await context.close()
  })

  test.beforeEach(async ({ page }) => {
    await irParaReceitas(page)
    receitasParaLimpar.length = 0
  })

  test.afterEach(async ({ page }) => {
    if (receitasParaLimpar.length === 0) return
    await irParaReceitas(page)
    for (const desc of receitasParaLimpar) {
      await page.fill('#receitasSearch', desc)
      await deletarReceitaPorDescricao(page, desc)
    }
  })

  // ── Criar ─────────────────────────────────────────────────────────────────

  test('cria uma nova receita e exibe na tabela', async ({ page }) => {
    const descricao = `Receita E2E ${Date.now()}`
    receitasParaLimpar.push(descricao)

    await criarReceita(page, descricao)

    await expect(page.locator('#tableReceitas tbody')).toContainText(descricao)
  })

  test('exibe erro ao tentar criar receita com descrição vazia', async ({ page }) => {
    const input = page.locator('#inputDescricaoReceita')
    const isRequired = await input.evaluate(el => el.required)
    expect(isRequired).toBe(true)
  })

  test('exibe erro ao criar receita com dados inválidos (valor zero)', async ({ page }) => {
    await page.fill('#inputDescricaoReceita', `Receita Inv ${Date.now()}`)
    await page.fill('#inputValorReceita', '0')
    await page.selectOption('#selectBancoReceita', { index: 1 })
    await page.selectOption('#selectRecorrenciaReceita', 'MENSAL')
    await page.fill('#inputDiaReceita', '5')
    await page.click('#formReceita button[type="submit"]')

    // Validation now shows field-level errors inline + a summary warning alert
    await expect(page.locator('#toastHue')).toBeVisible()
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-warning/)
    await expect(page.locator('#inputValorReceita')).toHaveClass(/is-invalid/)
  })

  // ── Editar ────────────────────────────────────────────────────────────────

  test('edita descrição da receita via modal', async ({ page }) => {
    const descOriginal   = `Receita Edit E2E ${Date.now()}`
    const descAtualizada = `Receita Edit OK ${Date.now()}`
    receitasParaLimpar.push(descAtualizada)

    await criarReceita(page, descOriginal)

    const linha = page.locator('#tableReceitas tbody tr').filter({ hasText: descOriginal })
    await linha.locator('.btn-editar-receita').click()

    const modal = page.locator('#modalEditarReceita')
    await expect(modal).toBeVisible()
    await expect(modal.locator('#editarReceitaDescricao')).toHaveValue(descOriginal)

    await modal.locator('#editarReceitaDescricao').fill(descAtualizada)
    await modal.locator('button[type="submit"]').click()

    await expect(modal).toBeHidden()

    // Confirma nome atualizado sem reload — testa atualização dinâmica
    // O Alpine limpa o filtro de busca após edição bem-sucedida
    await expect(page.locator('#tableReceitas tbody')).toContainText(descAtualizada)
    await expect(page.locator('#tableReceitas tbody')).not.toContainText(descOriginal)
  })

  // ── Excluir ───────────────────────────────────────────────────────────────

  test('exclui receita via modal de confirmação e remove da tabela', async ({ page }) => {
    const descricao = `Receita Del E2E ${Date.now()}`
    // Não adiciona a receitasParaLimpar — será deletada no próprio teste

    await criarReceita(page, descricao)

    const linha = page.locator('#tableReceitas tbody tr').filter({ hasText: descricao })
    await linha.locator('.btn-excluir-receita').click()

    const modal = page.locator('#modalExcluirReceita')
    await expect(modal).toBeVisible()
    await expect(modal.locator('#excluirReceitaDescricao')).toContainText(descricao)

    await modal.locator('#btnConfirmarExclusaoReceita').click()

    await expect(modal).toBeHidden()
    await expect(page.locator('#tableReceitas tbody')).not.toContainText(descricao)
    await expect(page.locator('#toastHue')).toContainText('excluída')
  })

  test('modal de exclusão exibe descrição correta e cancela sem excluir', async ({ page }) => {
    const descricao = `Receita Modal ${Date.now()}`
    receitasParaLimpar.push(descricao)

    await criarReceita(page, descricao)

    const linha = page.locator('#tableReceitas tbody tr').filter({ hasText: descricao })
    await linha.locator('.btn-excluir-receita').click()

    await expect(page.locator('#excluirReceitaDescricao')).toHaveText(descricao)

    // Cancela — receita permanece
    await page.locator('#modalExcluirReceita').getByText('Cancelar').click()
    await expect(page.locator('#tableReceitas tbody')).toContainText(descricao)
  })
})
