/**
 * Testes E2E — CRUD de Categorias Financeiras
 * Requer servidor rodando em http://localhost:3001 (webServer no playwright.config.js)
 */

const { test, expect } = require('@playwright/test')

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function irParaCategorias(page) {
  await page.goto('/cadastro/financeiro')
  // Clica na aba Categorias
  await page.locator('[data-bs-target="#categoriasFin"]').click()
  await page.waitForSelector('#tableCategorias')
}

async function criarCategoria(page, nome) {
  await page.fill('#inputNomeCategoria', nome)
  await page.click('#formCategoriaFin button[type="submit"]')
  await expect(page.locator('#toastHue')).toContainText('sucesso')
  // Recarrega via SSR e volta para a aba
  await irParaCategorias(page)
  await page.fill('#categoriasSearch', nome)
}

async function deletarCategoriaPorNome(page, nome) {
  await page.evaluate(async (nomeCategoria) => {
    const rows = [...document.querySelectorAll('#tableCategorias tbody tr')]
    const row  = rows.find(r => r.textContent.includes(nomeCategoria))
    if (!row) return
    const btn = row.querySelector('.btn-excluir-categoria')
    if (!btn) return
    const id = btn.dataset.id
    if (!id) return
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.content || ''
    await fetch(`/cadastro/api/categorias/${id}`, {
      method: 'DELETE', headers: { 'X-CSRF-Token': csrfToken }
    })
  }, nome)
}

// ─── Suite ────────────────────────────────────────────────────────────────────

test.describe('CRUD Categorias', () => {
  const categoriasParaLimpar = []

  test.beforeEach(async ({ page }) => {
    await irParaCategorias(page)
    categoriasParaLimpar.length = 0
  })

  test.afterEach(async ({ page }) => {
    if (categoriasParaLimpar.length === 0) return
    await irParaCategorias(page)
    for (const nome of categoriasParaLimpar) {
      await page.fill('#categoriasSearch', nome)
      await deletarCategoriaPorNome(page, nome)
    }
  })

  // ── Criar ───────────────────────────────────────────────────────────────────

  test('cria nova categoria e exibe na tabela', async ({ page }) => {
    const nome = `Cat E2E ${Date.now()}`
    categoriasParaLimpar.push(nome)

    await criarCategoria(page, nome)

    await expect(page.locator('#tableCategorias tbody')).toContainText(nome)
  })

  test('campo nome é obrigatório (required no HTML)', async ({ page }) => {
    const input = page.locator('#inputNomeCategoria')
    const isRequired = await input.evaluate(el => el.required)
    expect(isRequired).toBe(true)
  })

  test('exibe erro toast ao criar categoria com nome duplicado', async ({ page }) => {
    const nome = `Cat Dup E2E ${Date.now()}`
    categoriasParaLimpar.push(nome)

    await criarCategoria(page, nome)

    // Tenta criar novamente com o mesmo nome
    await page.fill('#inputNomeCategoria', nome)
    await page.click('#formCategoriaFin button[type="submit"]')

    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-danger/)
    await expect(page.locator('#toastHue')).toContainText('Já existe')
  })

  // ── Filtro ──────────────────────────────────────────────────────────────────

  test('filtro de busca exibe apenas categorias correspondentes', async ({ page }) => {
    const nomeA = `Cat Filtro AAA ${Date.now()}`
    const nomeB = `Cat Filtro BBB ${Date.now()}`
    categoriasParaLimpar.push(nomeA, nomeB)

    await criarCategoria(page, nomeA)
    await irParaCategorias(page)
    await criarCategoria(page, nomeB)

    await page.fill('#categoriasSearch', 'AAA')

    await expect(page.locator('#tableCategorias tbody')).toContainText(nomeA)
    await expect(page.locator('#tableCategorias tbody')).not.toContainText(nomeB)
  })

  // ── Editar ──────────────────────────────────────────────────────────────────

  test('edita nome da categoria via modal', async ({ page }) => {
    const nomeOriginal   = `Cat Edit E2E ${Date.now()}`
    const nomeAtualizado = `Cat Edit OK ${Date.now()}`
    categoriasParaLimpar.push(nomeAtualizado)

    await criarCategoria(page, nomeOriginal)

    const linha = page.locator('#tableCategorias tbody tr').filter({ hasText: nomeOriginal })
    await linha.locator('.btn-editar-categoria').click()

    const modal = page.locator('#modalEditarCategoria')
    await expect(modal).toBeVisible()
    await expect(modal.locator('#editarCategoriaNome')).toHaveValue(nomeOriginal)

    await modal.locator('#editarCategoriaNome').fill(nomeAtualizado)
    await modal.locator('button[type="submit"]').click()

    await expect(modal).toBeHidden()

    await expect(page.locator('#tableCategorias tbody')).toContainText(nomeAtualizado)
    await expect(page.locator('#tableCategorias tbody')).not.toContainText(nomeOriginal)
  })

  test('edição com nome duplicado exibe toast de erro e mantém modal aberto', async ({ page }) => {
    const nomeA = `Cat Conflict A ${Date.now()}`
    const nomeB = `Cat Conflict B ${Date.now()}`
    categoriasParaLimpar.push(nomeA, nomeB)

    await criarCategoria(page, nomeA)
    await irParaCategorias(page)
    await criarCategoria(page, nomeB)

    // Tenta renomear B para o nome de A
    await page.fill('#categoriasSearch', nomeB)
    const linha = page.locator('#tableCategorias tbody tr').filter({ hasText: nomeB })
    await linha.locator('.btn-editar-categoria').click()

    const modal = page.locator('#modalEditarCategoria')
    await expect(modal).toBeVisible()

    await modal.locator('#editarCategoriaNome').fill(nomeA)
    await modal.locator('button[type="submit"]').click()

    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-danger/)
    await expect(page.locator('#toastHue')).toContainText('Já existe')
  })

  // ── Excluir ─────────────────────────────────────────────────────────────────

  test('exclui categoria via modal de confirmação e remove da tabela', async ({ page }) => {
    const nome = `Cat Del E2E ${Date.now()}`
    // Não adiciona a categoriasParaLimpar — excluída no próprio teste

    await criarCategoria(page, nome)

    const linha = page.locator('#tableCategorias tbody tr').filter({ hasText: nome })
    await linha.locator('.btn-excluir-categoria').click()

    const modal = page.locator('#modalExcluirCategoria')
    await expect(modal).toBeVisible()
    await expect(modal).toContainText(nome)

    await modal.locator('#btnConfirmarExclusaoCategoria').click()

    await expect(modal).toBeHidden()
    await expect(page.locator('#toastHue')).toContainText('excluída')
    await expect(page.locator('#tableCategorias tbody')).not.toContainText(nome)
  })

  test('modal de exclusão exibe nome correto e cancela sem excluir', async ({ page }) => {
    const nome = `Cat Cancel E2E ${Date.now()}`
    categoriasParaLimpar.push(nome)

    await criarCategoria(page, nome)

    const linha = page.locator('#tableCategorias tbody tr').filter({ hasText: nome })
    await linha.locator('.btn-excluir-categoria').click()

    const modal = page.locator('#modalExcluirCategoria')
    await expect(modal).toBeVisible()
    await expect(modal).toContainText(nome)

    await modal.getByText('Cancelar').click()

    await expect(modal).toBeHidden()
    await expect(page.locator('#tableCategorias tbody')).toContainText(nome)
  })

  // ── Linha vazia ─────────────────────────────────────────────────────────────

  test('tabela exibe mensagem quando filtro não encontra resultado', async ({ page }) => {
    await page.fill('#categoriasSearch', 'zzzzzzzz_inexistente')
    await expect(page.locator('#tableCategorias tbody')).toContainText('Nenhuma categoria encontrada.')
  })
})
