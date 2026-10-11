/**
 * Testes E2E — Cadastro Financeiro (todas as abas)
 * Roda contra o servidor de homologação (http://localhost:3001).
 *
 * Cobre:
 *  1. Página carrega sem erros JS/DataTables em nenhuma aba
 *  2. Aba Bancos — CRUD básico (criar, editar, excluir)
 *  3. Aba Categorias — CRUD básico + filtro Alpine.js funciona sem conflito DataTables
 *  4. Aba Formas de Pagamento — criar e excluir
 *  5. Aba Cartões — criar e excluir
 *
 * Regressão específica: dashboard.js não deve inicializar DataTables em tabelas
 * gerenciadas pelo Alpine.js (tableCategorias, tableBancos, tableReceitas,
 * tableFormasPagamento). DataTables + Alpine.js x-for no mesmo elemento causa
 * conflito: paginação errada, erros de "Cannot reinitialise DataTable" e
 * falha nas atualizações reativas.
 */

const { test, expect } = require('@playwright/test')

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function irParaFinanceiro(page) {
  await page.goto('/cadastro/financeiro')
  await page.waitForLoadState('networkidle')
}

async function abrirAba(page, target) {
  await page.locator(`[data-bs-target="#${target}"]`).click()
  await page.waitForTimeout(300) // transição Bootstrap
}

function coletarErros(page) {
  const erros = []
  page.on('pageerror', e => erros.push(e.message))
  page.on('console', msg => {
    if (msg.type() === 'error') erros.push(msg.text())
    // Captura warnings do DataTables sobre conflito
    if (msg.type() === 'warn' && msg.text().includes('DataTables')) erros.push(msg.text())
  })
  return erros
}

async function getCsrf(page) {
  return page.evaluate(() => document.querySelector('meta[name="csrf-token"]')?.content || '')
}

// ─── 1. Sem erros JS em nenhuma aba ──────────────────────────────────────────

test.describe('Cadastro Financeiro — sem erros JS', () => {

  test('aba Bancos carrega sem erros JS ou DataTables', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    // Aba Bancos é a padrão (active)
    await page.waitForSelector('#tableBancos')
    expect(erros).toHaveLength(0)
  })

  test('aba Categorias carrega sem erros JS ou DataTables', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    await abrirAba(page, 'categoriasFin')
    await page.waitForSelector('#tableCategorias')
    expect(erros).toHaveLength(0)
  })

  test('aba Receitas carrega sem erros JS ou DataTables', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    await abrirAba(page, 'receitas')
    await page.waitForSelector('#tableReceitas')
    expect(erros).toHaveLength(0)
  })

  test('aba Formas de Pagamento carrega sem erros JS ou DataTables', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    await abrirAba(page, 'formasPagamento')
    await page.waitForSelector('#tableFormasPagamento')
    expect(erros).toHaveLength(0)
  })

  test('aba Cartões carrega sem erros JS ou DataTables', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    await abrirAba(page, 'cartoes')
    expect(erros).toHaveLength(0)
  })

})

// ─── 2. Aba Bancos — CRUD ────────────────────────────────────────────────────

test.describe('Aba Bancos', () => {

  test('cria banco e aparece na tabela sem recarregar', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    const nome = `Banco E2E ${Date.now()}`

    await page.fill('#inputNomeBanco', nome)
    await page.locator('#formBanco button[type="submit"]').click()

    await expect(page.locator('#toastHue')).toContainText('sucesso', { timeout: 6000 })
    await expect(page.locator('#tableBancos tbody')).toContainText(nome)
    expect(erros).toHaveLength(0)

    // Cleanup
    const csrf = await getCsrf(page)
    await page.evaluate(async ({ nome, csrf }) => {
      const rows = [...document.querySelectorAll('#tableBancos tbody tr')]
      const row  = rows.find(r => r.textContent.includes(nome))
      const btn  = row?.querySelector('.btn-excluir-banco')
      if (btn) await fetch(`/cadastro/api/bancos/${btn.dataset.id}`, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } })
    }, { nome, csrf })
  })

  test('edita banco via modal sem recarregar', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    const nomeOrig = `Banco Edit E2E ${Date.now()}`
    const nomeNovo = `Banco Edit OK ${Date.now()}`

    // Cria via API
    const csrf = await getCsrf(page)
    const bancoId = await page.evaluate(async ({ nome, csrf }) => {
      const res  = await fetch('/cadastro/api/bancos', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ nome }) })
      return (await res.json()).id
    }, { nome: nomeOrig, csrf })

    await page.reload()
    await page.waitForLoadState('networkidle')

    const linha = page.locator('#tableBancos tbody tr').filter({ hasText: nomeOrig })
    await linha.locator('.btn-editar-banco').click()
    await page.waitForSelector('#modalEditarBanco.show')

    await page.fill('#editarBancoNome', nomeNovo)
    await page.locator('#modalEditarBanco button[type="submit"]').click()

    await expect(page.locator('#tableBancos tbody')).toContainText(nomeNovo, { timeout: 6000 })
    await expect(page.locator('#tableBancos tbody')).not.toContainText(nomeOrig)
    expect(erros).toHaveLength(0)

    // Cleanup
    await page.evaluate(async ({ id, csrf }) => {
      await fetch(`/cadastro/api/bancos/${id}`, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } })
    }, { id: bancoId, csrf })
  })

  test('exclui banco via modal', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    const nome = `Banco Del E2E ${Date.now()}`

    const csrf = await getCsrf(page)
    await page.evaluate(async ({ nome, csrf }) => {
      await fetch('/cadastro/api/bancos', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ nome }) })
    }, { nome, csrf })

    await page.reload()
    await page.waitForLoadState('networkidle')

    const linha = page.locator('#tableBancos tbody tr').filter({ hasText: nome })
    await linha.locator('.btn-excluir-banco').click()
    await page.waitForSelector('#modalExcluirBanco.show')

    await page.locator('#btnConfirmarExclusaoBanco').click()

    await expect(page.locator('#toastHue')).toContainText('excluído', { timeout: 6000 })
    await expect(page.locator('#tableBancos tbody')).not.toContainText(nome)
    expect(erros).toHaveLength(0)
  })

})

// ─── 3. Aba Categorias — regressão DataTables + Alpine.js ────────────────────

test.describe('Aba Categorias — sem conflito DataTables', () => {

  test('tabela NÃO tem wrapper DataTables (datatables_wrapper)', async ({ page }) => {
    await irParaFinanceiro(page)
    await abrirAba(page, 'categoriasFin')
    await page.waitForSelector('#tableCategorias')

    // Se DataTables estiver inicializado, ele cria um #tableCategorias_wrapper
    const wrapper = await page.locator('#tableCategorias_wrapper').count()
    expect(wrapper).toBe(0)
  })

  test('filtro Alpine.js funciona após criar categoria (reatividade sem DataTables)', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    await abrirAba(page, 'categoriasFin')

    const nome = `Cat Reactiv E2E ${Date.now()}`

    await page.fill('#inputNomeCategoria', nome)
    await page.locator('#formCategoriaFin button[type="submit"]').click()
    await expect(page.locator('#toastHue')).toContainText('sucesso', { timeout: 6000 })

    // Nova categoria deve aparecer reativamente sem recarregar
    await expect(page.locator('#tableCategorias tbody')).toContainText(nome)

    // Filtro Alpine.js deve ocultar linhas não correspondentes
    await page.fill('#categoriasSearch', nome.slice(0, 10))
    await expect(page.locator('#tableCategorias tbody')).toContainText(nome)

    await page.fill('#categoriasSearch', 'zzzzzz_nao_existe_xpto')
    await expect(page.locator('#tableCategorias tbody')).toContainText('Nenhuma categoria encontrada.')

    expect(erros).toHaveLength(0)

    // Cleanup
    const csrf = await getCsrf(page)
    await page.evaluate(async ({ nome, csrf }) => {
      await page.evaluate
      const rows = [...document.querySelectorAll('#tableCategorias tbody tr')]
      const row  = rows.find(r => r.textContent.includes(nome))
      const btn  = row?.querySelector('.btn-excluir-categoria')
      if (btn) await fetch(`/cadastro/api/categorias/${btn.dataset.id}`, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } })
    }, { nome, csrf })
  })

  test('contagem de linhas é correta após criar via Alpine.js (sem DataTables paginando)', async ({ page }) => {
    await irParaFinanceiro(page)
    await abrirAba(page, 'categoriasFin')

    const nomeA = `Cat Count A ${Date.now()}`
    const nomeB = `Cat Count B ${Date.now()}`
    const csrf  = await getCsrf(page)

    // Cria dois via API
    await page.evaluate(async ({ nomeA, nomeB, csrf }) => {
      await fetch('/cadastro/api/categorias', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ nome: nomeA }) })
      await fetch('/cadastro/api/categorias', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ nome: nomeB }) })
    }, { nomeA, nomeB, csrf })

    await page.reload()
    await page.waitForLoadState('networkidle')
    await abrirAba(page, 'categoriasFin')

    // Filtra para ver só os criados pelo teste
    await page.fill('#categoriasSearch', 'Cat Count')

    const linhas = page.locator('#tableCategorias tbody tr').filter({ hasText: 'Cat Count' })
    await expect(linhas).toHaveCount(2)

    // Não deve existir o controle de paginação do DataTables
    await expect(page.locator('#tableCategorias_paginate')).toHaveCount(0)

    // Cleanup
    await page.evaluate(async ({ nomeA, nomeB, csrf }) => {
      const rows = [...document.querySelectorAll('#tableCategorias tbody tr')]
      for (const nome of [nomeA, nomeB]) {
        const row = rows.find(r => r.textContent.includes(nome))
        const btn = row?.querySelector('.btn-excluir-categoria')
        if (btn) await fetch(`/cadastro/api/categorias/${btn.dataset.id}`, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } })
      }
    }, { nomeA, nomeB, csrf })
  })

})

// ─── 4. Aba Formas de Pagamento ───────────────────────────────────────────────

test.describe('Aba Formas de Pagamento', () => {

  test('cria forma de pagamento e aparece na tabela', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    await abrirAba(page, 'formasPagamento')
    const nome = `FP E2E ${Date.now()}`

    await page.fill('#inputNomeFormaPagamento', nome)
    await page.locator('#formFormaPagamento button[type="submit"]').click()
    await expect(page.locator('#toastHue')).toContainText('sucesso', { timeout: 6000 })
    await expect(page.locator('#tableFormasPagamento tbody')).toContainText(nome)
    expect(erros).toHaveLength(0)

    // Cleanup
    const csrf = await getCsrf(page)
    await page.evaluate(async ({ nome, csrf }) => {
      const rows = [...document.querySelectorAll('#tableFormasPagamento tbody tr')]
      const row  = rows.find(r => r.textContent.includes(nome))
      const btn  = row?.querySelector('.btn-excluir-fp')
      if (btn) await fetch(`/cadastro/api/formas-pagamento/${btn.dataset.id}`, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } })
    }, { nome, csrf })
  })

})

// ─── 5. Aba Cartões ───────────────────────────────────────────────────────────

test.describe('Aba Cartões', () => {

  test('cria cartão e aparece na tabela', async ({ page }) => {
    const erros = coletarErros(page)
    await irParaFinanceiro(page)
    await abrirAba(page, 'cartoes')
    const nome = `Cartão E2E ${Date.now()}`

    await page.fill('input[x-model="nome"]', nome)
    await page.locator('input[x-model="limite"]').fill('1000')
    await page.locator('input[x-model="diaVencimento"]').fill('10')
    await page.locator('#formCartao button[type="submit"]').click()

    await expect(page.locator('#toastHue')).toContainText('Cartão criado', { timeout: 6000 })
    await expect(page.locator('#cartoes .col-md-8 table tbody')).toContainText(nome)
    expect(erros).toHaveLength(0)

    // Cleanup — exclui via modal
    const linha = page.locator('#cartoes .col-md-8 table tbody tr').filter({ hasText: nome })
    await linha.locator('button.btn-outline-danger').click()
    await page.waitForSelector('#modalExcluirCartao.show')
    await page.locator('#modalExcluirCartao button.btn-danger').click()
    await expect(page.locator('#toastHue')).toContainText('excluído', { timeout: 6000 })
  })

})
