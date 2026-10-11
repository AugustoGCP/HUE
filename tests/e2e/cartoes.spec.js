/**
 * Testes E2E — Cartões de Crédito
 * Roda contra o servidor de homologação (http://localhost:3001).
 * Usa storageState com sessão autenticada (auth.json).
 *
 * Cobre:
 *  1. Página carrega sem erros JS
 *  2. Criar cartão via cadastro
 *  3. Clicar no card → painel de lançamentos aparece
 *  4. Abrir modal Novo Lançamento
 *  5. Criar lançamento RECORRENTE
 *  6. Lançamento aparece na tabela
 *  7. Criar lançamento PARCELADO (mostra campo parcelas)
 *  8. Excluir lançamento
 *  9. Excluir cartão via cadastro
 */

const { test, expect } = require('@playwright/test')

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function getCsrf(page) {
  return page.evaluate(() => document.querySelector('meta[name="csrf-token"]').content)
}

async function irParaCartoes(page) {
  await page.goto('/financeiro/cartoes')
  await page.waitForLoadState('networkidle')
}

async function irParaCadastroFinanceiro(page) {
  await page.goto('/cadastro/financeiro')
  await page.waitForLoadState('networkidle')
}

async function abrirTabCartoes(page) {
  await irParaCadastroFinanceiro(page)
  await page.click('button[data-bs-target="#cartoes"]')
  await page.waitForSelector('#cartoes.show', { timeout: 3000 })
}

async function criarCartaoViaApi(page, nome, limite = 5000, diaVencimento = 10) {
  const csrf = await getCsrf(page)
  return page.evaluate(async ({ n, l, d, c }) => {
    const res = await fetch('/cadastro/api/cartoes', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c },
      body:    JSON.stringify({ nome: n, limite: l, diaVencimento: d })
    })
    const data = await res.json()
    return data.id
  }, { n: nome, l: limite, d: diaVencimento, c: csrf })
}

async function removerCartaoViaApi(page, id) {
  const csrf = await getCsrf(page)
  await page.evaluate(async ({ pid, c }) => {
    await fetch(`/cadastro/api/cartoes/${pid}`, {
      method:  'DELETE',
      headers: { 'X-CSRF-Token': c }
    })
  }, { pid: id, c: csrf })
}

// ─── Testes ──────────────────────────────────────────────────────────────────

test.describe('Cartões de Crédito', () => {
  let cartaoId = null
  const cartaoNome = `Cartao E2E ${Date.now()}`

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    await page.goto('/financeiro/cartoes')
    cartaoId = await criarCartaoViaApi(page, cartaoNome, 5000, 10)
    await page.close()
  })

  test.afterAll(async ({ browser }) => {
    if (!cartaoId) return
    const page = await browser.newPage()
    await page.goto('/financeiro/cartoes')
    await removerCartaoViaApi(page, cartaoId)
    await page.close()
  })

  // ─── 1. Página carrega sem erros JS ────────────────────────────────────────

  test('página carrega sem erros JavaScript no console', async ({ page }) => {
    const erros = []
    page.on('console', msg => {
      if (msg.type() === 'error') erros.push(msg.text())
    })
    page.on('pageerror', err => erros.push(err.message))

    await irParaCartoes(page)

    // Filtra erros de rede de CDN (fora do controle) e foca em erros JS
    const errosJs = erros.filter(e =>
      !e.includes('net::ERR') &&
      !e.includes('Failed to load resource') &&
      !e.includes('favicon')
    )
    expect(errosJs, `Erros JS encontrados: ${errosJs.join('; ')}`).toHaveLength(0)
  })

  // ─── 2. Card do cartão é visível ───────────────────────────────────────────

  test('card do cartão aparece na página', async ({ page }) => {
    await irParaCartoes(page)

    const card = page.locator(`.cartao-card[data-cartao-id="${cartaoId}"]`)
    await expect(card).toBeVisible()
    await expect(card).toContainText(cartaoNome)
  })

  // ─── 3. Clicar no card exibe o painel de lançamentos ──────────────────────

  test('clicar no card exibe o painel de lançamentos', async ({ page }) => {
    await irParaCartoes(page)

    // Painel começa oculto
    await expect(page.locator('#painelLancamentos')).toBeHidden()

    // Clica no card
    await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"]`).click()

    // Painel aparece
    await expect(page.locator('#painelLancamentos')).toBeVisible()

    // Título do painel mostra o nome do cartão
    await expect(page.locator('#tituloLancamentos')).toContainText(cartaoNome)
  })

  // ─── 4. Borda azul aparece no card selecionado ────────────────────────────

  test('card selecionado recebe borda azul', async ({ page }) => {
    await irParaCartoes(page)
    await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"]`).click()

    const border = await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"]`).evaluate(
      el => el.style.border
    )
    // Browsers may normalize #0d6efd → rgb(13, 110, 253)
    expect(border).toMatch(/#0d6efd|rgb\(13,\s*110,\s*253\)/)
  })

  // ─── 5. Botão Novo Lançamento abre o modal ────────────────────────────────

  test('botão Novo Lançamento abre o modal', async ({ page }) => {
    await irParaCartoes(page)
    await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"]`).click()
    await expect(page.locator('#painelLancamentos')).toBeVisible()

    await page.locator('#painelLancamentos button:has-text("Novo Lançamento")').click()

    await expect(page.locator('#modalNovoLancamento')).toBeVisible()
    await expect(page.locator('#modalCartaoNome')).toContainText(cartaoNome)
  })

  // ─── 6. Criar lançamento RECORRENTE ───────────────────────────────────────

  test('criar lançamento RECORRENTE aparece na tabela', async ({ page }) => {
    await irParaCartoes(page)
    await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"]`).click()
    await page.locator('#painelLancamentos button:has-text("Novo Lançamento")').click()
    await expect(page.locator('#modalNovoLancamento')).toBeVisible()

    await page.fill('#inputDescricao', 'Netflix E2E')
    await page.fill('#inputValor', '55,90')
    await page.selectOption('#inputTipo', 'RECORRENTE')

    await page.locator('#formNovoLancamento button[type="submit"]').click()

    // Modal fecha
    await expect(page.locator('#modalNovoLancamento')).toBeHidden({ timeout: 5000 })

    // Toast de sucesso
    await expect(page.locator('#toastMsg')).toContainText('adicionado')

    // Lançamento aparece na tabela
    await expect(page.locator('#bodyLancamentos')).toContainText('Netflix E2E')
    await expect(page.locator('#bodyLancamentos')).toContainText('Recorrente')
  })

  // ─── 7. Lançamento PARCELADO exibe campo de parcelas ─────────────────────

  test('tipo PARCELADO exibe campo de número de parcelas', async ({ page }) => {
    await irParaCartoes(page)
    await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"]`).click()
    await page.locator('#painelLancamentos button:has-text("Novo Lançamento")').click()
    await expect(page.locator('#modalNovoLancamento')).toBeVisible()

    // Campo de parcelas começa oculto
    await expect(page.locator('#groupParcelas')).toBeHidden()

    // Seleciona PARCELADO
    await page.selectOption('#inputTipo', 'PARCELADO')

    // Campo de parcelas aparece
    await expect(page.locator('#groupParcelas')).toBeVisible()
  })

  // ─── 8. Criar lançamento PARCELADO ────────────────────────────────────────

  test('criar lançamento PARCELADO aparece na tabela com Nx', async ({ page }) => {
    await irParaCartoes(page)
    await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"]`).click()
    await page.locator('#painelLancamentos button:has-text("Novo Lançamento")').click()
    await expect(page.locator('#modalNovoLancamento')).toBeVisible()

    await page.fill('#inputDescricao', 'Notebook E2E')
    await page.fill('#inputValor', '300,00')
    await page.selectOption('#inputTipo', 'PARCELADO')
    await page.fill('#inputParcelas', '12')

    await page.locator('#formNovoLancamento button[type="submit"]').click()
    await expect(page.locator('#modalNovoLancamento')).toBeHidden({ timeout: 5000 })

    await expect(page.locator('#bodyLancamentos')).toContainText('Notebook E2E')
    await expect(page.locator('#bodyLancamentos')).toContainText('12x')
  })

  // ─── 9. Fatura do card atualiza após lançamento ───────────────────────────

  test('fatura do card atualiza após criar lançamento', async ({ page }) => {
    await irParaCartoes(page)

    // Valor inicial da fatura (já tem Netflix E2E + Notebook E2E dos testes anteriores)
    const faturaAntes = await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"] .fatura-valor`).textContent()

    await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"]`).click()
    await page.locator('#painelLancamentos button:has-text("Novo Lançamento")').click()

    await page.fill('#inputDescricao', 'Spotify E2E')
    await page.fill('#inputValor', '21,90')
    await page.selectOption('#inputTipo', 'RECORRENTE')
    await page.locator('#formNovoLancamento button[type="submit"]').click()
    await expect(page.locator('#modalNovoLancamento')).toBeHidden({ timeout: 5000 })

    // Fatura do card foi atualizada
    const faturaDepois = await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"] .fatura-valor`).textContent()
    expect(faturaDepois).not.toBe(faturaAntes)
  })

  // ─── 10. Excluir lançamento ───────────────────────────────────────────────

  test('excluir lançamento remove da tabela', async ({ page }) => {
    await irParaCartoes(page)
    await page.locator(`.cartao-card[data-cartao-id="${cartaoId}"]`).click()

    // Aguarda lançamentos carregarem
    await expect(page.locator('#bodyLancamentos')).not.toContainText('Carregando', { timeout: 3000 })

    // Verifica que "Spotify E2E" está na tabela
    await expect(page.locator('#bodyLancamentos')).toContainText('Spotify E2E')

    // Clica em excluir (botão na linha do Spotify)
    const linhaSpotify = page.locator('#bodyLancamentos tr', { hasText: 'Spotify E2E' })
    await linhaSpotify.locator('button.btn-outline-danger').click()

    // Modal de confirmação aparece
    await expect(page.locator('#modalExcluirLancamento')).toBeVisible()
    await expect(page.locator('#excluirLancNome')).toContainText('Spotify E2E')

    await page.locator('#btnConfirmarExcluirLanc').click()

    // Modal fecha e item some da tabela
    await expect(page.locator('#modalExcluirLancamento')).toBeHidden({ timeout: 5000 })
    await expect(page.locator('#bodyLancamentos')).not.toContainText('Spotify E2E')
  })

  // ─── 11. CRUD de cartão via Cadastro ─────────────────────────────────────

  test('cartão aparece na tab Cartões do Cadastro Financeiro', async ({ page }) => {
    await abrirTabCartoes(page)
    await expect(page.locator('#cartoes')).toContainText(cartaoNome)
  })

  test('excluir cartão remove da lista', async ({ page }) => {
    // Navega primeiro para ter CSRF token disponível
    await irParaCadastroFinanceiro(page)
    const tmpNome = `Cartao Temp ${Date.now()}`
    const tmpId = await criarCartaoViaApi(page, tmpNome, 1000, 5)

    await abrirTabCartoes(page)
    await expect(page.locator('#cartoes')).toContainText(tmpNome)

    // Clica em excluir (Alpine.js abre modal)
    await page.locator('#cartoes tbody tr', { hasText: tmpNome })
               .locator('button.btn-outline-danger').click()

    await expect(page.locator('#modalExcluirCartao')).toBeVisible()
    await page.locator('#modalExcluirCartao button.btn-danger').click()

    await expect(page.locator('#modalExcluirCartao')).toBeHidden({ timeout: 5000 })
    // Checks the table (not #cartoes, which includes hidden modal text)
    await expect(page.locator('#cartoes table')).not.toContainText(tmpNome)
  })
})
