/**
 * Testes E2E — Contas Bancárias
 * Cobre: cards, lançamento de receita, conciliação.
 * Requer servidor rodando em http://localhost:3000.
 */

const { test, expect } = require('@playwright/test')

const BASE = 'http://localhost:3000'

// ─── Helpers via browser fetch (CSRF-aware) ───────────────────────────────────

async function apiPost(page, url, dados) {
  return page.evaluate(async ({ url, dados }) => {
    const csrf = document.querySelector('meta[name="csrf-token"]')?.content || ''
    const res  = await fetch(url, {
      method:  'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body:    JSON.stringify(dados)
    })
    return res.json()
  }, { url, dados })
}

async function apiDelete(page, url) {
  return page.evaluate(async (url) => {
    const csrf = document.querySelector('meta[name="csrf-token"]')?.content || ''
    await fetch(url, { method: 'DELETE', headers: { 'X-CSRF-Token': csrf } })
  }, url)
}

async function irParaContasBancarias(page) {
  await page.goto('/financeiro/contas-bancarias')
  // Aguarda Alpine renderizar os cards
  await page.waitForFunction(() =>
    document.querySelector('[x-data="contasBancarias()"]') !== null ||
    document.querySelector('[data-banco-id]') !== null ||
    document.querySelector('.row.g-3.mb-4') !== null
  )
}

// ─── Setup / Teardown ─────────────────────────────────────────────────────────

test.describe('Contas Bancárias', () => {
  let bancoId
  let receitaId      // lançada no teste de confirmação (some do card após lançamento)
  let receitaErroId  // usada apenas para testes de validação de erro (nunca lançada)
  const nomeBanco = `CB Test ${Date.now()}`

  test.beforeAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: 'tests/e2e/auth.json' })
    const page    = await context.newPage()
    await page.goto('/cadastro/financeiro')

    const bancoDados  = await apiPost(page, '/cadastro/api/bancos', { nome: nomeBanco })
    bancoId           = bancoDados.id

    const receitaDados = await apiPost(page, '/cadastro/api/receitas', {
      descricao:   'Salário E2E',
      valor:       5000,
      bancoId,
      recorrencia: 'MENSAL',
      diaReceb:    5
    })
    receitaId = receitaDados.id

    // Receita separada para testes que precisam do botão de lançar sem ter lançado antes
    const receitaErroDados = await apiPost(page, '/cadastro/api/receitas', {
      descricao:   'Salário E2E Validação',
      valor:       5000,
      bancoId,
      recorrencia: 'MENSAL',
      diaReceb:    6
    })
    receitaErroId = receitaErroDados.id

    await context.close()
  })

  test.afterAll(async ({ browser }) => {
    const context = await browser.newContext({ storageState: 'tests/e2e/auth.json' })
    const page    = await context.newPage()
    await page.goto('/cadastro/financeiro')

    if (receitaErroId) await apiDelete(page, `/cadastro/api/receitas/${receitaErroId}`)
    if (receitaId)     await apiDelete(page, `/cadastro/api/receitas/${receitaId}`)
    if (bancoId)       await apiDelete(page, `/cadastro/api/bancos/${bancoId}`)

    await context.close()
  })

  // ── Cards ──────────────────────────────────────────────────────────────────

  test('página carrega e exibe o card do banco', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)
    await expect(card).toBeVisible()
    await expect(card).toContainText(nomeBanco)
  })

  test('saldo inicial zero exibe text-success', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)
    await expect(card.locator('h4')).toHaveClass(/text-success/)
    await expect(card.locator('h4')).toContainText('R$')
  })

  test('card exibe a receita configurada com botão de lançar', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)
    await expect(card).toContainText('Salário E2E')
    await expect(card.locator('.btn-lancar-receita').first()).toBeVisible()
  })

  // ── Lançamento ─────────────────────────────────────────────────────────────

  test('modal de lançamento abre com valor pré-preenchido', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)
    await card.locator('.btn-lancar-receita').first().click()

    await expect(page.locator('#modalLancarReceita')).toBeVisible()
    await expect(page.locator('#inputLancarValor')).toHaveValue(/5\.000,00/)
    await expect(page.locator('#inputLancarData')).not.toHaveValue('')
  })

  test('confirmar lançamento atualiza saldo no card e exibe toast', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)

    // Saldo inicial
    const saldoAntes = await card.locator('h4').textContent()

    // Abre modal e confirma
    await card.locator('.btn-lancar-receita').first().click()
    await expect(page.locator('#modalLancarReceita')).toBeVisible()
    await page.locator('#btnConfirmarLancamento').click()

    // Toast de sucesso
    await expect(page.locator('#toastHue')).toBeVisible()
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)
    await expect(page.locator('#toastHue')).toContainText('lançado')

    // Modal fecha
    await expect(page.locator('#modalLancarReceita')).toBeHidden()

    // Saldo aumentou (R$ 5.000,00 creditado)
    const saldoDepois = await card.locator('h4').textContent()
    expect(saldoDepois).not.toBe(saldoAntes)
    await expect(card.locator('h4')).toContainText('5.000')
  })

  test('lançamento com valor zero exibe erro de validação', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)
    await card.locator('.btn-lancar-receita').first().click()
    await expect(page.locator('#modalLancarReceita')).toBeVisible()

    await page.locator('#inputLancarValor').fill('0')
    await page.locator('#btnConfirmarLancamento').click()

    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-warning/)
    await expect(page.locator('#inputLancarValor')).toHaveClass(/is-invalid/)
  })

  // ── Conciliação ────────────────────────────────────────────────────────────

  test('modal de conciliação abre ao clicar no botão do card', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)
    await card.locator('button[title="Conciliar saldo"]').click()

    await expect(page.locator('#modalConciliacao')).toBeVisible()
    // Banco já vem pré-selecionado
    await expect(page.locator('#selectConciliarBanco')).toHaveValue(String(bancoId))
  })

  test('confirmar conciliação exibe badge Divergência quando saldoReal ≠ saldo sistema', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)
    await card.locator('button[title="Conciliar saldo"]').click()

    await expect(page.locator('#modalConciliacao')).toBeVisible()
    // Informa um saldo diferente do sistema
    await page.locator('#inputSaldoReal').fill('1234')
    await page.locator('#btnConfirmarConciliacao').click()

    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)
    await expect(page.locator('#modalConciliacao')).toBeHidden()
    await expect(card.locator('.badge.bg-warning')).toBeVisible()
    await expect(card).toContainText('Divergência')
  })

  test('conciliação com saldoReal igual ao saldo exibe badge Conciliado', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)

    // Obtém saldo atual do card para igualar
    const saldoTexto = await card.locator('h4').textContent()
    // Extrai número do saldo (ex: "R$ 5.000,00" → "5.000,00" → 5000)
    const saldoNum = parseFloat(
      saldoTexto.replace(/[R$\s]/g, '').replace(/\./g, '').replace(',', '.')
    )

    await card.locator('button[title="Conciliar saldo"]').click()
    await expect(page.locator('#modalConciliacao')).toBeVisible()
    await page.locator('#inputSaldoReal').fill(String(saldoNum))
    await page.locator('#btnConfirmarConciliacao').click()

    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)
    await expect(card.locator('.badge.bg-success')).toBeVisible()
    await expect(card).toContainText('Conciliado')
  })

  test('conciliação sem banco selecionado exibe toast de aviso', async ({ page }) => {
    await irParaContasBancarias(page)
    // Abre via botão do header (sem banco pré-selecionado)
    await page.locator('button:has-text("Conciliar")').first().click()
    await expect(page.locator('#modalConciliacao')).toBeVisible()

    // Garante que nenhum banco está selecionado
    await page.locator('#selectConciliarBanco').selectOption('')
    await page.locator('#inputSaldoReal').fill('100')
    await page.locator('#btnConfirmarConciliacao').click()

    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-warning/)
  })

  // ── Exclusão de movimentação ───────────────────────────────────────────────

  test('excluir movimentação remove a linha da tabela e reduz o saldo', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)

    // Lança a receita para criar uma movimentação
    await card.locator('.btn-lancar-receita').first().click()
    await expect(page.locator('#modalLancarReceita')).toBeVisible()
    await page.locator('#btnConfirmarLancamento').click()
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)

    // Obtém o saldo após o lançamento
    const saldoDepois = await card.locator('h4').textContent()

    // Filtra a tabela pelo banco do teste para evitar linhas de outros bancos
    // (lixo de runs anteriores pode poluir o DataTable com movimentações de outros bancos)
    await page.locator('#selectBancoMovimentacoes').selectOption(nomeBanco)

    // Localiza a linha pela descrição da receita recém-lançada (receitaErroId)
    const tabela    = page.locator('#tableMovimentacoes')
    const movRow    = tabela.locator('tbody tr').filter({ hasText: 'Salário E2E Validação' }).first()
    const movIdAttr = await movRow.getAttribute('data-mov-id')
    expect(movIdAttr).not.toBeNull()

    // Clica no botão excluir da linha correta
    await movRow.locator('.btn-excluir').click()
    await expect(page.locator('#modalExcluirMovimentacao')).toBeVisible()

    // Confirma a exclusão
    await page.locator('#btnConfirmarExclusao').click()

    // Toast de sucesso
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)

    // Modal fechou
    await expect(page.locator('#modalExcluirMovimentacao')).toBeHidden()

    // Linha removida da tabela
    await expect(tabela.locator(`tr[data-mov-id="${movIdAttr}"]`)).toHaveCount(0)

    // Saldo voltou ao valor anterior ao lançamento (retry até Alpine atualizar)
    await expect(card.locator('h4')).not.toHaveText(saldoDepois)
  })

  test('excluir movimentação faz a receita MENSAL reaparecer no card', async ({ page }) => {
    await irParaContasBancarias(page)
    const card = page.locator(`[data-banco-id="${bancoId}"]`)

    // Lança a receita de erro (ainda não lançada neste ponto do suite)
    await card.locator('.btn-lancar-receita').first().click()
    await expect(page.locator('#modalLancarReceita')).toBeVisible()
    await page.locator('#btnConfirmarLancamento').click()
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)

    // Após o lançamento a receita some do card
    await expect(card.locator('.btn-lancar-receita')).toHaveCount(0)

    // Filtra a tabela pelo banco do teste e localiza a linha pela descrição da receita
    await page.locator('#selectBancoMovimentacoes').selectOption(nomeBanco)
    const tabela = page.locator('#tableMovimentacoes')
    const movRow = tabela.locator('tbody tr').filter({ hasText: 'Salário E2E Validação' }).first()
    const movId  = await movRow.getAttribute('data-mov-id')
    await movRow.locator('.btn-excluir').click()
    await expect(page.locator('#modalExcluirMovimentacao')).toBeVisible()
    await page.locator('#btnConfirmarExclusao').click()
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)

    // Página recarrega para confirmar que o servidor também não retorna mais a movimentação
    await irParaContasBancarias(page)

    // A receita voltou a aparecer (lançamento soft-deletado libera o período)
    await expect(card.locator('.btn-lancar-receita').first()).toBeVisible()
  })
})
