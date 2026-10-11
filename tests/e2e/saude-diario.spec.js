/**
 * Testes E2E — Saúde > Diário
 * Roda contra o servidor de homologação (http://localhost:3001).
 * Usa storageState com sessão autenticada (auth.json).
 *
 * Cobre:
 *  1. Página carrega sem erros JS e exibe balanço
 *  2. Registrar exercício via modal
 *  3. Remover exercício via botão excluir
 *  4. Registrar refeição FORA via modal
 *  5. Remover refeição
 */

const { test, expect } = require('@playwright/test')

const DATA_HOJE = new Date().toISOString().slice(0, 10)

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function irParaDiario(page, data = DATA_HOJE) {
  await page.goto(`/saude/diario?data=${data}`)
  await page.waitForLoadState('networkidle')
}

async function getCsrf(page) {
  return page.evaluate(() => document.querySelector('meta[name="csrf-token"]')?.content || '')
}

async function criarExercicioApi(page, data = DATA_HOJE) {
  const csrf = await getCsrf(page)
  return page.evaluate(async ({ d, csrf, data }) => {
    const res = await fetch('/saude/api/exercicios', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ data, descricao: d, tipo: 'CARDIO', duracao: 20, calorias: 150 })
    })
    const json = await res.json()
    return json.id ?? null
  }, { d: `Corrida E2E ${Date.now()}`, csrf, data })
}

async function removerExercicioApi(page, id) {
  const csrf = await getCsrf(page)
  await page.evaluate(async ({ id, csrf }) => {
    await fetch('/saude/api/exercicios/' + id, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } })
  }, { id, csrf })
}

async function criarRefeicaoForaApi(page, bancoId, data = DATA_HOJE) {
  const csrf = await getCsrf(page)
  return page.evaluate(async ({ bancoId, csrf, data }) => {
    const res = await fetch('/saude/api/refeicoes', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ data, tipo: 'JANTAR', local: 'FORA', bancoId, valor: '25' })
    })
    const json = await res.json()
    return json.id ?? null
  }, { bancoId, csrf, data })
}

async function removerRefeicaoApi(page, id) {
  const csrf = await getCsrf(page)
  await page.evaluate(async ({ id, csrf }) => {
    await fetch('/saude/api/refeicoes/' + id, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } })
  }, { id, csrf })
}

async function getBancoId(page) {
  // Bancos são carregados via SSR e expostos em window.__hueDiario.bancos
  return page.evaluate(() => window.__hueDiario?.bancos?.[0]?.id ?? null)
}

async function limparExerciciosDoDia(page, data = DATA_HOJE) {
  const csrf = await getCsrf(page)
  await page.evaluate(async ({ data, csrf }) => {
    const res = await fetch('/saude/api/exercicios?data=' + data, { headers: { 'X-CSRF-Token': csrf } })
    if (!res.ok) return
    const lista = await res.json()
    for (const e of lista) {
      await fetch('/saude/api/exercicios/' + e.id, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } })
    }
  }, { data, csrf })
}

async function limparRefeicoesDoDia(page, data = DATA_HOJE) {
  const csrf = await getCsrf(page)
  await page.evaluate(async ({ data, csrf }) => {
    const res = await fetch('/saude/api/refeicoes?data=' + data, { headers: { 'X-CSRF-Token': csrf } })
    if (!res.ok) return
    const lista = await res.json()
    for (const r of lista) {
      await fetch('/saude/api/refeicoes/' + r.id, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } })
    }
  }, { data, csrf })
}

// ─── Testes ───────────────────────────────────────────────────────────────────

test.describe('Saúde — Diário', () => {

  // ── 1. Página carrega ──────────────────────────────────────────────────────

  test('página carrega sem erros JS e exibe cards de balanço', async ({ page }) => {
    const erros = []
    page.on('pageerror', e => erros.push(e.message))
    await irParaDiario(page)

    await expect(page.locator('h1.h2')).toContainText('Diário de Saúde')

    // Verifica os 4 cards de balanço
    await expect(page.locator('.card').filter({ hasText: 'Consumidas' })).toBeVisible()
    await expect(page.locator('.card').filter({ hasText: 'Gastas' })).toBeVisible()
    await expect(page.locator('.card').filter({ hasText: 'Líquido' })).toBeVisible()
    await expect(page.locator('.card').filter({ hasText: 'Saldo' })).toBeVisible()

    expect(erros).toHaveLength(0)
  })

  // ── 2. Registrar exercício via modal ───────────────────────────────────────

  test('registrar exercício via modal e exibir na lista', async ({ page }) => {
    await irParaDiario(page)
    await limparExerciciosDoDia(page)
    await page.reload()
    await page.waitForLoadState('networkidle')

    // Abre modal de exercício
    await page.locator('.card-header button', { hasText: 'Registrar' }).nth(1).click()
    await page.waitForSelector('#modalExercicio.show')

    // Preenche descrição, duração e calorias
    await page.locator('#modalExercicio input[x-model="formEx.descricao"]').fill('Corrida E2E')
    await page.locator('#modalExercicio input[x-model="formEx.duracao"]').fill('25')
    await page.locator('#modalExercicio input[x-model="formEx.calorias"]').fill('220')

    await page.locator('#modalExercicio .modal-footer .btn-primary').click()

    await expect(page.locator('#toastDiario')).toContainText('registrado', { timeout: 8000 })
    await page.waitForSelector('#modalExercicio:not(.show)')

    // Verifica que aparece na lista
    const listaEx = page.locator('.card').filter({ hasText: 'Exercícios' }).locator('.list-group')
    await expect(listaEx).toContainText('Corrida E2E')
    await expect(listaEx).toContainText('25 min')
    await expect(listaEx).toContainText('220 kcal')

    await limparExerciciosDoDia(page)
  })

  // ── 3. Remover exercício ───────────────────────────────────────────────────

  test('remover exercício via botão excluir', async ({ page }) => {
    await irParaDiario(page)
    await limparExerciciosDoDia(page)

    const exId = await criarExercicioApi(page)
    expect(exId).not.toBeNull()

    await page.reload()
    await page.waitForLoadState('networkidle')

    const listaEx = page.locator('.card').filter({ hasText: 'Exercícios' }).locator('.list-group')
    await expect(listaEx.locator('.list-group-item')).toHaveCount(1)

    page.once('dialog', d => d.accept())
    await listaEx.locator('button.btn-outline-danger').first().click()

    await expect(page.locator('#toastDiario')).toContainText('removido', { timeout: 8000 })
    await expect(listaEx).not.toBeVisible()
    await expect(page.locator('.card').filter({ hasText: 'Exercícios' })).toContainText('Nenhum exercício')
  })

  // ── 4. Registrar refeição FORA via modal ───────────────────────────────────

  test('registrar refeição FORA e exibir na lista', async ({ page }) => {
    await irParaDiario(page)
    await limparRefeicoesDoDia(page)
    await page.reload()
    await page.waitForLoadState('networkidle')

    // Verifica se há bancos disponíveis
    const bancoId = await getBancoId(page)
    if (!bancoId) {
      test.skip('Nenhum banco cadastrado no ambiente de homologação')
      return
    }

    // Abre modal de refeição
    await page.locator('.card-header button', { hasText: 'Registrar' }).first().click()
    await page.waitForSelector('#modalRefeicao.show')

    // Seleciona tipo e local FORA
    await page.locator('#modalRefeicao select[x-model="formRef.tipo"]').selectOption('JANTAR')
    await page.locator('#modalRefeicao select[x-model="formRef.local"]').selectOption('FORA')
    await page.waitForTimeout(300) // Alpine reativa

    // Seleciona banco e preenche valor
    await page.locator('#modalRefeicao select[x-model="formRef.bancoId"]').selectOption({ index: 1 })
    await page.locator('#modalRefeicao input[x-model="formRef.valor"]').fill('30')

    await page.locator('#modalRefeicao .modal-footer .btn-primary').click()

    await expect(page.locator('#toastDiario')).toContainText('registrada', { timeout: 8000 })
    await page.waitForSelector('#modalRefeicao:not(.show)')

    const listaRef = page.locator('.card').filter({ hasText: 'Refeições' }).locator('.list-group')
    await expect(listaRef).toContainText('Jantar')
    await expect(listaRef).toContainText('Fora')

    await limparRefeicoesDoDia(page)
  })

  // ── 5. Remover refeição ────────────────────────────────────────────────────

  test('remover refeição via botão excluir', async ({ page }) => {
    await irParaDiario(page)
    await limparRefeicoesDoDia(page)

    const bancoId = await getBancoId(page)
    if (!bancoId) {
      test.skip('Nenhum banco cadastrado no ambiente de homologação')
      return
    }

    const refId = await criarRefeicaoForaApi(page, bancoId)
    expect(refId).not.toBeNull()

    await page.reload()
    await page.waitForLoadState('networkidle')

    const listaRef = page.locator('.card').filter({ hasText: 'Refeições' }).locator('.list-group')
    await expect(listaRef.locator('.list-group-item')).toHaveCount(1)

    page.once('dialog', d => d.accept())
    await listaRef.locator('button.btn-outline-danger').first().click()

    await expect(page.locator('#toastDiario')).toContainText('removida', { timeout: 8000 })
    await expect(page.locator('.card').filter({ hasText: 'Refeições' })).toContainText('Nenhuma refeição')
  })

})
