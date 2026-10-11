/**
 * Testes E2E — Saúde > Evolução Corporal
 * Roda contra o servidor de homologação (http://localhost:3001).
 * Usa storageState com sessão autenticada (auth.json).
 *
 * Cobre:
 *  1. Página carrega sem erros JS
 *  2. Registrar nova medida corporal via modal
 *  3. Editar medida existente
 *  4. Remover medida
 *  5. Criar meta de saúde
 *  6. Remover meta ativa
 */

const { test, expect } = require('@playwright/test')

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function irParaEvolucao(page) {
  await page.goto('/saude/evolucao')
  await page.waitForLoadState('networkidle')
}

async function getCsrf(page) {
  return page.evaluate(() => document.querySelector('meta[name="csrf-token"]')?.content || '')
}

async function criarMedidaApi(page, dados = {}) {
  const csrf = await getCsrf(page)
  return page.evaluate(async ({ d, csrf }) => {
    const res = await fetch('/saude/api/medidas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(d)
    })
    const json = await res.json()
    return json.id ?? null
  }, { d: { data: '2026-01-10', peso: '80', altura: '175', ...dados }, csrf })
}

async function removerMedidaApi(page, id) {
  const csrf = await getCsrf(page)
  await page.evaluate(async ({ id, csrf }) => {
    await fetch('/saude/api/medidas/' + id, {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': csrf }
    })
  }, { id, csrf })
}

async function criarMetaApi(page, dados = {}) {
  const csrf = await getCsrf(page)
  return page.evaluate(async ({ d, csrf }) => {
    const res = await fetch('/saude/api/metas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify(d)
    })
    const json = await res.json()
    return json.id ?? null
  }, { d: { dataInicio: '2026-01-01', pesoAlvo: '75', gorduraAlvo: '15', ...dados }, csrf })
}

async function removerMetaApi(page, id) {
  const csrf = await getCsrf(page)
  await page.evaluate(async ({ id, csrf }) => {
    await fetch('/saude/api/metas/' + id, {
      method: 'DELETE',
      headers: { 'X-CSRF-Token': csrf }
    })
  }, { id, csrf })
}

async function limparMedidasApi(page) {
  const csrf = await getCsrf(page)
  const medidas = await page.evaluate(async (csrf) => {
    const res = await fetch('/saude/api/medidas', { headers: { 'X-CSRF-Token': csrf } })
    return res.ok ? res.json() : []
  }, csrf)
  for (const m of medidas) await removerMedidaApi(page, m.id)
}

async function limparMetasApi(page) {
  const csrf = await getCsrf(page)
  const metas = await page.evaluate(async (csrf) => {
    const res = await fetch('/saude/api/metas', { headers: { 'X-CSRF-Token': csrf } })
    return res.ok ? res.json() : []
  }, csrf)
  for (const m of metas) await removerMetaApi(page, m.id)
}

// ─── Testes ───────────────────────────────────────────────────────────────────

test.describe('Saúde — Evolução Corporal', () => {

  // ── 1. Página carrega ──────────────────────────────────────────────────────

  test('página carrega sem erros JS', async ({ page }) => {
    const erros = []
    page.on('pageerror', e => erros.push(e.message))
    await irParaEvolucao(page)
    await expect(page.locator('h1.h2')).toContainText('Evolução Corporal')
    expect(erros).toHaveLength(0)
  })

  // ── 2. Registrar medida via modal ──────────────────────────────────────────

  test('registrar nova medida via modal e exibir na tabela', async ({ page }) => {
    await irParaEvolucao(page)
    await limparMedidasApi(page)
    await page.reload()
    await page.waitForLoadState('networkidle')

    // Abre modal
    await page.locator('.btn-toolbar button', { hasText: 'Medida' }).click()
    await page.waitForSelector('#modalMedida.show')

    // Preenche campos
    await page.locator('#modalMedida input[type="date"]').fill('2026-01-15')
    const inputs = page.locator('#modalMedida input[inputmode="decimal"]')
    await inputs.nth(0).fill('78')   // peso
    await inputs.nth(1).fill('175')  // altura
    await inputs.nth(2).fill('19')   // gordura

    await page.locator('#modalMedida .modal-footer .btn-primary').click()

    await expect(page.locator('#toastEvolucao')).toContainText('registrada', { timeout: 8000 })
    await page.waitForSelector('#modalMedida:not(.show)')
    await page.waitForSelector('table tbody tr')

    const tabela = page.locator('table tbody')
    await expect(tabela).toContainText('2026-01-15')
    await expect(tabela).toContainText('78 kg')
    await expect(tabela).toContainText('175 cm')
    await expect(tabela).toContainText('Sobrepeso')

    // Cleanup
    await limparMedidasApi(page)
  })

  // ── 3. Editar medida ──────────────────────────────────────────────────────

  test('editar medida existente atualiza tabela', async ({ page }) => {
    await irParaEvolucao(page)
    await limparMedidasApi(page)

    const medidaId = await criarMedidaApi(page, { data: '2026-02-10', peso: '82', altura: '175' })
    expect(medidaId).not.toBeNull()

    await page.reload()
    await page.waitForLoadState('networkidle')
    await page.waitForSelector('table tbody tr')

    const linha = page.locator('table tbody tr').filter({ hasText: '2026-02-10' })
    await expect(linha).toBeVisible()
    await linha.locator('button.btn-outline-secondary').click()
    await page.waitForSelector('#modalMedida.show')

    // Altera peso para 81
    const inputPeso = page.locator('#modalMedida input[inputmode="decimal"]').nth(0)
    await inputPeso.clear()
    await inputPeso.fill('81')

    await page.locator('#modalMedida .modal-footer .btn-primary').click()

    await expect(page.locator('#toastEvolucao')).toContainText('atualizada', { timeout: 8000 })
    await page.waitForSelector('#modalMedida:not(.show)')
    await page.waitForSelector('table tbody tr')

    await expect(linha).toContainText('81 kg')

    if (medidaId) await removerMedidaApi(page, medidaId)
  })

  // ── 4. Remover medida ─────────────────────────────────────────────────────

  test('remover medida via botão excluir', async ({ page }) => {
    await irParaEvolucao(page)
    await limparMedidasApi(page)

    const medidaId = await criarMedidaApi(page, { data: '2026-03-05', peso: '79', altura: '175' })
    expect(medidaId).not.toBeNull()

    await page.reload()
    await page.waitForLoadState('networkidle')
    await page.waitForSelector('table tbody tr')

    const linha = page.locator('table tbody tr').filter({ hasText: '2026-03-05' })
    await expect(linha).toBeVisible()

    page.once('dialog', d => d.accept())
    await linha.locator('button.btn-outline-danger').click()

    await expect(page.locator('#toastEvolucao')).toContainText('removida', { timeout: 8000 })
    await expect(page.locator('table tbody')).not.toContainText('2026-03-05')
  })

  // ── 5. Criar meta ────────────────────────────────────────────────────────

  test('criar meta de saúde exibe card de meta ativa', async ({ page }) => {
    await irParaEvolucao(page)
    await limparMetasApi(page)
    await page.reload()
    await page.waitForLoadState('networkidle')

    // Abre modal meta
    await page.locator('.btn-toolbar button', { hasText: 'Meta' }).click()
    await page.waitForSelector('#modalMeta.show')

    // Preenche dataInicio
    await page.locator('#modalMeta input[type="date"]').first().fill('2026-01-01')
    const inputs = page.locator('#modalMeta input[inputmode="decimal"]')
    await inputs.nth(0).fill('72')  // pesoAlvo
    await inputs.nth(1).fill('14')  // gorduraAlvo

    await page.locator('#modalMeta .modal-footer .btn-primary').click()

    await expect(page.locator('#toastEvolucao')).toContainText('criada', { timeout: 8000 })
    await page.waitForSelector('#modalMeta:not(.show)')

    const cardMeta = page.locator('.card.border-0').filter({ hasText: 'Meta Ativa' })
    await expect(cardMeta).toBeVisible()
    await expect(cardMeta).toContainText('72 kg')
    await expect(cardMeta).toContainText('14%')

    // Cleanup
    await limparMetasApi(page)
  })

  // ── 6. Remover meta ───────────────────────────────────────────────────────

  test('remover meta ativa exibe alerta de nenhuma meta', async ({ page }) => {
    await irParaEvolucao(page)
    await limparMetasApi(page)
    const metaId = await criarMetaApi(page)
    expect(metaId).not.toBeNull()

    await page.reload()
    await page.waitForLoadState('networkidle')

    const cardMeta = page.locator('.card.border-0').filter({ hasText: 'Meta Ativa' })
    await expect(cardMeta).toBeVisible()

    page.once('dialog', d => d.accept())
    await cardMeta.locator('button.btn-outline-danger').click()

    await expect(page.locator('#toastEvolucao')).toContainText('removida', { timeout: 8000 })
    await expect(page.locator('.alert-info')).toContainText('Nenhuma meta ativa')
  })
})
