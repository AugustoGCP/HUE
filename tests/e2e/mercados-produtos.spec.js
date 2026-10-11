/**
 * Testes E2E — CRUD de Mercados e Produtos
 * Roda contra o servidor de homologação (http://localhost:3001).
 * Usa storageState com sessão autenticada (auth.json).
 */

const { test, expect } = require('@playwright/test')

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function irParaMercado(page) {
  await page.goto('/cadastro/mercado')
  await page.waitForSelector('#tableMercados')
}

async function irParaProdutos(page) {
  await page.goto('/cadastro/mercado')
  await page.locator('[data-bs-target="#produtos"]').click()
  await page.waitForSelector('#tableProdutos')
}

async function deletarMercadoPorNome(page, nome) {
  await page.evaluate(async (n) => {
    const rows = [...document.querySelectorAll('#tableMercados tbody tr')]
    const row  = rows.find(r => r.textContent.includes(n))
    if (!row) return
    const btn = row.querySelector('.btn-excluir-mercado')
    if (!btn) return
    const csrf = document.querySelector('meta[name="csrf-token"]')?.content || ''
    await fetch(`/cadastro/api/mercados/${btn.dataset.id}`, {
      method: 'DELETE', headers: { 'X-CSRF-Token': csrf }
    })
  }, nome)
}

async function deletarProdutoPorNome(page, nome) {
  await page.evaluate(async (n) => {
    const rows = [...document.querySelectorAll('#tableProdutos tbody tr')]
    const row  = rows.find(r => r.textContent.includes(n))
    if (!row) return
    const btn = row.querySelector('.btn-excluir-produto')
    if (!btn) return
    const csrf = document.querySelector('meta[name="csrf-token"]')?.content || ''
    await fetch(`/cadastro/api/produtos/${btn.dataset.id}`, {
      method: 'DELETE', headers: { 'X-CSRF-Token': csrf }
    })
  }, nome)
}

// ─── Mercados ──────────────────────────────────────────────────────────────────

test.describe('CRUD Mercados', () => {
  const mercadosParaLimpar = []

  test.beforeEach(async ({ page }) => {
    await irParaMercado(page)
    mercadosParaLimpar.length = 0
  })

  test.afterEach(async ({ page }) => {
    if (mercadosParaLimpar.length === 0) return
    await irParaMercado(page)
    for (const nome of mercadosParaLimpar) {
      await page.fill('#mercadosSearch', nome)
      await deletarMercadoPorNome(page, nome)
    }
  })

  test('cria um novo mercado e exibe na tabela', async ({ page }) => {
    const nome = `Mercado E2E ${Date.now()}`
    mercadosParaLimpar.push(nome)

    await page.fill('#inputNomeMercado', nome)
    await page.click('#formMercado button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await irParaMercado(page)
    await page.fill('#mercadosSearch', nome)
    await expect(page.locator('#tableMercados tbody')).toContainText(nome)
  })

  test('campo nome é required — não submete vazio', async ({ page }) => {
    const isRequired = await page.locator('#inputNomeMercado').evaluate(el => el.required)
    expect(isRequired).toBe(true)
  })

  test('exibe erro ao criar mercado com nome duplicado', async ({ page }) => {
    const nome = `Mercado Dup E2E ${Date.now()}`
    mercadosParaLimpar.push(nome)

    await page.fill('#inputNomeMercado', nome)
    await page.click('#formMercado button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await page.fill('#inputNomeMercado', nome)
    await page.click('#formMercado button[type="submit"]')

    await expect(page.locator('#toastHue')).toContainText('nome')
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-danger/)
  })

  test('edita nome do mercado via modal', async ({ page }) => {
    const nomeOriginal   = `Mercado Edit E2E ${Date.now()}`
    const nomeAtualizado = `Mercado Edit OK ${Date.now()}`
    mercadosParaLimpar.push(nomeAtualizado)

    await page.fill('#inputNomeMercado', nomeOriginal)
    await page.click('#formMercado button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await irParaMercado(page)
    await page.fill('#mercadosSearch', nomeOriginal)

    const linha = page.locator('#tableMercados tbody tr').filter({ hasText: nomeOriginal })
    await linha.locator('.btn-editar-mercado').click()

    const modal = page.locator('#modalEditarMercado')
    await expect(modal).toBeVisible()
    await expect(modal.locator('#editarMercadoNome')).toHaveValue(nomeOriginal)

    await modal.locator('#editarMercadoNome').fill(nomeAtualizado)
    await modal.locator('button[type="submit"]').click()

    await expect(modal).toBeHidden()
    await expect(page.locator('#tableMercados tbody')).toContainText(nomeAtualizado)
    await expect(page.locator('#tableMercados tbody')).not.toContainText(nomeOriginal)
  })

  test('exclui mercado via modal de confirmação e remove da tabela', async ({ page }) => {
    const nome = `Mercado Del E2E ${Date.now()}`

    await page.fill('#inputNomeMercado', nome)
    await page.click('#formMercado button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await irParaMercado(page)
    await page.fill('#mercadosSearch', nome)

    const linha = page.locator('#tableMercados tbody tr').filter({ hasText: nome })
    await linha.locator('.btn-excluir-mercado').click()

    const modal = page.locator('#modalExcluirMercado')
    await expect(modal).toBeVisible()
    await expect(modal.locator('#excluirMercadoNome')).toContainText(nome)

    await modal.locator('#btnConfirmarExclusaoMercado').click()

    await expect(modal).toBeHidden()
    await expect(page.locator('#tableMercados tbody')).not.toContainText(nome)
    await expect(page.locator('#toastHue')).toContainText('excluído')
  })

  test('modal de exclusão exibe nome correto e cancela sem excluir', async ({ page }) => {
    const nome = `Mercado Cancel E2E ${Date.now()}`
    mercadosParaLimpar.push(nome)

    await page.fill('#inputNomeMercado', nome)
    await page.click('#formMercado button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await irParaMercado(page)
    await page.fill('#mercadosSearch', nome)

    const linha = page.locator('#tableMercados tbody tr').filter({ hasText: nome })
    await linha.locator('.btn-excluir-mercado').click()

    await expect(page.locator('#excluirMercadoNome')).toHaveText(nome)

    await page.locator('#modalExcluirMercado').getByText('Cancelar').click()
    await expect(page.locator('#tableMercados tbody')).toContainText(nome)
  })
})

// ─── Produtos ──────────────────────────────────────────────────────────────────

test.describe('CRUD Produtos', () => {
  const produtosParaLimpar = []

  test.beforeEach(async ({ page }) => {
    await irParaProdutos(page)
    produtosParaLimpar.length = 0
  })

  test.afterEach(async ({ page }) => {
    if (produtosParaLimpar.length === 0) return
    await irParaProdutos(page)
    for (const nome of produtosParaLimpar) {
      await page.fill('#produtosSearch', nome)
      await deletarProdutoPorNome(page, nome)
    }
  })

  test('cria um novo produto sem unidade e exibe na tabela', async ({ page }) => {
    const nome = `Produto E2E ${Date.now()}`
    produtosParaLimpar.push(nome)

    await page.fill('#inputNomeProduto', nome)
    await page.click('#formProduto button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await irParaProdutos(page)
    await page.fill('#produtosSearch', nome)
    await expect(page.locator('#tableProdutos tbody')).toContainText(nome)
  })

  test('cria produto com unidade e exibe na tabela', async ({ page }) => {
    const nome = `Produto Unid E2E ${Date.now()}`
    produtosParaLimpar.push(nome)

    await page.fill('#inputNomeProduto', nome)
    await page.fill('#inputUnidadeProduto', 'kg')
    await page.click('#formProduto button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await irParaProdutos(page)
    await page.fill('#produtosSearch', nome)
    const linha = page.locator('#tableProdutos tbody tr').filter({ hasText: nome })
    await expect(linha).toContainText('kg')
  })

  test('campo nome é required — não submete vazio', async ({ page }) => {
    const isRequired = await page.locator('#inputNomeProduto').evaluate(el => el.required)
    expect(isRequired).toBe(true)
  })

  test('exibe erro ao criar produto com nome duplicado', async ({ page }) => {
    const nome = `Produto Dup E2E ${Date.now()}`
    produtosParaLimpar.push(nome)

    await page.fill('#inputNomeProduto', nome)
    await page.click('#formProduto button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await page.fill('#inputNomeProduto', nome)
    await page.click('#formProduto button[type="submit"]')

    await expect(page.locator('#toastHue')).toContainText('nome')
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-danger/)
  })

  test('edita nome e unidade do produto via modal', async ({ page }) => {
    const nomeOriginal   = `Produto Edit E2E ${Date.now()}`
    const nomeAtualizado = `Produto Edit OK ${Date.now()}`
    produtosParaLimpar.push(nomeAtualizado)

    await page.fill('#inputNomeProduto', nomeOriginal)
    await page.click('#formProduto button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await irParaProdutos(page)
    await page.fill('#produtosSearch', nomeOriginal)

    const linha = page.locator('#tableProdutos tbody tr').filter({ hasText: nomeOriginal })
    await linha.locator('.btn-editar-produto').click()

    const modal = page.locator('#modalEditarProduto')
    await expect(modal).toBeVisible()
    await expect(modal.locator('#editarProdutoNome')).toHaveValue(nomeOriginal)

    await modal.locator('#editarProdutoNome').fill(nomeAtualizado)
    await modal.locator('#editarProdutoUnidade').fill('L')
    await modal.locator('button[type="submit"]').click()

    await expect(modal).toBeHidden()
    await expect(page.locator('#tableProdutos tbody')).toContainText(nomeAtualizado)
    await expect(page.locator('#tableProdutos tbody')).not.toContainText(nomeOriginal)
  })

  test('exclui produto via modal de confirmação e remove da tabela', async ({ page }) => {
    const nome = `Produto Del E2E ${Date.now()}`

    await page.fill('#inputNomeProduto', nome)
    await page.click('#formProduto button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await irParaProdutos(page)
    await page.fill('#produtosSearch', nome)

    const linha = page.locator('#tableProdutos tbody tr').filter({ hasText: nome })
    await linha.locator('.btn-excluir-produto').click()

    const modal = page.locator('#modalExcluirProduto')
    await expect(modal).toBeVisible()
    await expect(modal.locator('#excluirProdutoNome')).toContainText(nome)

    await modal.locator('#btnConfirmarExclusaoProduto').click()

    await expect(modal).toBeHidden()
    await expect(page.locator('#tableProdutos tbody')).not.toContainText(nome)
    await expect(page.locator('#toastHue')).toContainText('excluído')
  })

  test('modal de exclusão exibe nome correto e cancela sem excluir', async ({ page }) => {
    const nome = `Produto Cancel E2E ${Date.now()}`
    produtosParaLimpar.push(nome)

    await page.fill('#inputNomeProduto', nome)
    await page.click('#formProduto button[type="submit"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await irParaProdutos(page)
    await page.fill('#produtosSearch', nome)

    const linha = page.locator('#tableProdutos tbody tr').filter({ hasText: nome })
    await linha.locator('.btn-excluir-produto').click()

    await expect(page.locator('#excluirProdutoNome')).toHaveText(nome)

    await page.locator('#modalExcluirProduto').getByText('Cancelar').click()
    await expect(page.locator('#tableProdutos tbody')).toContainText(nome)
  })
})
