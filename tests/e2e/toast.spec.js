/**
 * Testes E2E — Toast de feedback global
 * Verifica posição, classes de cor e comportamento do #toastHue em /cadastro/financeiro.
 */

const { test, expect } = require('@playwright/test')

async function irParaBancos(page) {
  await page.goto('/cadastro/financeiro')
  await page.waitForSelector('#tableBancos')
}

async function deletarBancoPorNome(page, nome) {
  await page.evaluate(async (n) => {
    const row = [...document.querySelectorAll('#tableBancos tbody tr')].find(r => r.textContent.includes(n))
    if (!row) return
    const btn = row.querySelector('.btn-excluir-banco')
    if (btn?.dataset.id) await fetch(`/cadastro/api/bancos/${btn.dataset.id}`, { method: 'DELETE' })
  }, nome)
}

test.describe('Toast de feedback', () => {
  test.beforeEach(async ({ page }) => {
    await irParaBancos(page)
  })

  // ── Posição ───────────────────────────────────────────────────────────────

  test('container do toast está posicionado no canto inferior direito', async ({ page }) => {
    const container = page.locator('.toast-container')
    await expect(container).toHaveClass(/bottom-0/)
    await expect(container).toHaveClass(/end-0/)
  })

  // ── Classes de cor ────────────────────────────────────────────────────────

  test('exibe toast text-bg-success ao criar banco', async ({ page }) => {
    const nome = `Toast OK ${Date.now()}`

    await page.fill('#inputNomeBanco', nome)
    await page.click('#formBanco button[type="submit"]')

    await expect(page.locator('#toastHue')).toBeVisible()
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    await deletarBancoPorNome(page, nome)
  })

  test('exibe toast text-bg-danger ao criar banco com nome duplicado', async ({ page }) => {
    const nome = `Toast Dup ${Date.now()}`

    // Cria o banco
    await page.fill('#inputNomeBanco', nome)
    await page.click('#formBanco button[type="submit"]')
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)

    // Tenta criar duplicado
    await page.fill('#inputNomeBanco', nome)
    await page.click('#formBanco button[type="submit"]')

    await expect(page.locator('#toastHue')).toBeVisible()
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-danger/)

    await deletarBancoPorNome(page, nome)
  })

  test('exibe toast text-bg-warning ao tentar salvar banco com nome vazio', async ({ page }) => {
    // O form tem novalidate — Alpine executa criar() e detecta nome vazio
    await page.click('#formBanco button[type="submit"]')

    await expect(page.locator('#toastHue')).toBeVisible()
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-warning/)
    await expect(page.locator('#toastHue')).toContainText('Informe o nome do banco')
  })

  test('exibe toast text-bg-success ao excluir banco', async ({ page }) => {
    const nome = `Toast Del ${Date.now()}`

    await page.fill('#inputNomeBanco', nome)
    await page.click('#formBanco button[type="submit"]')
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)

    await page.fill('#bancosSearch', nome)
    const linha = page.locator('#tableBancos tbody tr').filter({ hasText: nome })
    await linha.locator('.btn-excluir-banco').click()
    await page.locator('#btnConfirmarExclusaoBanco').click()

    await expect(page.locator('#toastHue')).toBeVisible()
    await expect(page.locator('#toastHue')).toHaveClass(/text-bg-success/)
    await expect(page.locator('#toastHue')).toContainText('excluído')
  })

  // ── Comportamento ─────────────────────────────────────────────────────────

  test('botão de fechar do toast o oculta imediatamente', async ({ page }) => {
    const nome = `Toast Close ${Date.now()}`

    await page.fill('#inputNomeBanco', nome)
    await page.click('#formBanco button[type="submit"]')

    const toast = page.locator('#toastHue')
    await expect(toast).toBeVisible()

    await toast.locator('[data-bs-dismiss="toast"]').click()
    await expect(toast).toBeHidden()

    await deletarBancoPorNome(page, nome)
  })
})
