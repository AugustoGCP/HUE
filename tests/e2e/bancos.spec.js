/**
 * Testes E2E — CRUD de Bancos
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

async function irParaBancos(page) {
  await page.goto('/cadastro/financeiro')
  await page.waitForSelector('#tableBancos')
}

/**
 * Cria um banco via form, confirma alerta de sucesso e recarrega a página
 * (SSR garante que o banco está na tabela independente de paginação).
 * Retorna o nome do banco criado.
 */
async function criarBanco(page, nome) {
  await page.fill('#inputNomeBanco', nome)
  await page.click('#formBanco button[type="submit"]')
  await expect(page.locator('#toastHue')).toContainText('sucesso')
  // Recarrega via SSR para garantir visibilidade sem depender de paginação dinâmica
  await irParaBancos(page)
  // Filtra para isolar a linha
  await page.fill('#bancosSearch', nome)
  return nome
}

/**
 * Exclui um banco pelo nome usando a API diretamente via fetch no contexto do browser
 * (aproveita o cookie de sessão ativo).
 */
async function deletarBancoPorNome(page, nome) {
  await page.evaluate(async (nomeBanco) => {
    const rows = [...document.querySelectorAll('#tableBancos tbody tr')]
    const row  = rows.find(r => r.textContent.includes(nomeBanco))
    if (!row) return
    const btn = row.querySelector('.btn-excluir-banco')
    if (!btn) return
    const id = btn.dataset.id
    if (!id) return
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || ''
    await fetch(`/cadastro/api/bancos/${id}`, {
      method: 'DELETE', headers: { 'X-CSRF-Token': csrfToken }
    })
  }, nome)
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

test.describe('CRUD Bancos', () => {
  // Bancos criados durante os testes — limpos em afterEach
  const bancosParaLimpar = []

  test.beforeEach(async ({ page }) => {
    await irParaBancos(page)
    bancosParaLimpar.length = 0
  })

  test.afterEach(async ({ page }) => {
    if (bancosParaLimpar.length === 0) return
    // Recarrega para garantir que todos os bancos estão visíveis no DOM
    await irParaBancos(page)
    for (const nome of bancosParaLimpar) {
      await page.fill('#bancosSearch', nome)
      await deletarBancoPorNome(page, nome)
    }
  })

  // ── Criar ─────────────────────────────────────────────────────────────────

  test('cria um novo banco e exibe na tabela', async ({ page }) => {
    const nomeBanco = `Banco E2E ${Date.now()}`
    bancosParaLimpar.push(nomeBanco)

    await criarBanco(page, nomeBanco)

    await expect(page.locator('#tableBancos tbody')).toContainText(nomeBanco)
  })

  test('exibe erro ao tentar criar banco com nome vazio', async ({ page }) => {
    const input = page.locator('#inputNomeBanco')
    const isRequired = await input.evaluate(el => el.required)
    expect(isRequired).toBe(true)
  })

  test('exibe erro ao criar banco com nome duplicado', async ({ page }) => {
    const nomeBanco = `Banco Dup E2E ${Date.now()}`
    bancosParaLimpar.push(nomeBanco)

    await criarBanco(page, nomeBanco)

    // Tenta criar de novo (mesma página, filtro ativo)
    await page.fill('#inputNomeBanco', nomeBanco)
    await page.click('#formBanco button[type="submit"]')

    await expect(page.locator('#toastHue')).toContainText('nome')
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-danger/)
  })

  // ── Editar ────────────────────────────────────────────────────────────────

  test('edita nome do banco via modal', async ({ page }) => {
    const nomeOriginal   = `Banco Edit E2E ${Date.now()}`
    const nomeAtualizado = `Banco Edit OK ${Date.now()}`
    bancosParaLimpar.push(nomeAtualizado) // após edição o nome é o atualizado

    await criarBanco(page, nomeOriginal)

    // Abre modal de edição
    const linha = page.locator('#tableBancos tbody tr').filter({ hasText: nomeOriginal })
    await linha.locator('.btn-editar-banco').click()

    const modal = page.locator('#modalEditarBanco')
    await expect(modal).toBeVisible()
    await expect(modal.locator('#editarBancoNome')).toHaveValue(nomeOriginal)

    await modal.locator('#editarBancoNome').fill(nomeAtualizado)
    await modal.locator('button[type="submit"]').click()

    await expect(modal).toBeHidden()

    // Confirma nome atualizado (sem reload — testa atualização dinâmica)
    // O Alpine limpa o filtro de busca após edição bem-sucedida
    await expect(page.locator('#tableBancos tbody')).toContainText(nomeAtualizado)
    await expect(page.locator('#tableBancos tbody')).not.toContainText(nomeOriginal)
  })

  // ── Excluir ───────────────────────────────────────────────────────────────

  test('exclui banco via modal de confirmação e remove da tabela', async ({ page }) => {
    const nomeBanco = `Banco Del E2E ${Date.now()}`
    // Não adiciona a bancosParaLimpar — será deletado no próprio teste

    await criarBanco(page, nomeBanco)

    const linha = page.locator('#tableBancos tbody tr').filter({ hasText: nomeBanco })
    await linha.locator('.btn-excluir-banco').click()

    const modal = page.locator('#modalExcluirBanco')
    await expect(modal).toBeVisible()
    await expect(modal.locator('#excluirBancoNome')).toContainText(nomeBanco)

    await modal.locator('#btnConfirmarExclusaoBanco').click()

    await expect(modal).toBeHidden()
    await expect(page.locator('#tableBancos tbody')).not.toContainText(nomeBanco)
    await expect(page.locator('#toastHue')).toContainText('excluído')
  })

  test('modal de exclusão exibe nome do banco correto e cancela sem excluir', async ({ page }) => {
    const nomeBanco = `Banco Nome Modal ${Date.now()}`
    bancosParaLimpar.push(nomeBanco)

    await criarBanco(page, nomeBanco)

    const linha = page.locator('#tableBancos tbody tr').filter({ hasText: nomeBanco })
    await linha.locator('.btn-excluir-banco').click()

    await expect(page.locator('#excluirBancoNome')).toHaveText(nomeBanco)

    // Cancela — banco permanece
    await page.locator('#modalExcluirBanco').getByText('Cancelar').click()
    await expect(page.locator('#tableBancos tbody')).toContainText(nomeBanco)
  })
})
