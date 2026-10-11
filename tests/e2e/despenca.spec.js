/**
 * Testes E2E — Despença
 * Roda contra o servidor de homologação (http://localhost:3001).
 * Usa storageState com sessão autenticada (auth.json).
 */

const { test, expect } = require('@playwright/test')

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function irParaDespenca(page) {
  await page.goto('/mercado/despenca')
  await page.waitForSelector('table')
}

async function getProdutoIdPorNome(page, nome) {
  return page.evaluate(async (n) => {
    const res  = await fetch('/cadastro/api/produtos')
    if (!res.ok) return null
    const list = await res.json()
    const p    = list.find(x => x.nome === n)
    return p ? p.id : null
  }, nome)
}

async function limparItemDespenca(page, produtoId) {
  await page.evaluate(async (pId) => {
    const csrf = document.querySelector('meta[name="csrf-token"]')?.content || ''
    // Busca o item na despença pelo botão com data-id
    const btns = [...document.querySelectorAll('.btn-excluir-item')]
    for (const btn of btns) {
      const id = btn.dataset.id
      if (!id) continue
      // Verifica se pertence ao produto via lista Alpine (window.__hue)
      const item = (window.__hue?.itens || []).find(i => String(i.id) === String(id) && i.produtoId === pId)
      if (item) {
        await fetch(`/mercado/api/despenca/${id}`, {
          method: 'DELETE', headers: { 'X-CSRF-Token': csrf }
        })
        break
      }
    }
  }, produtoId)
}

async function criarProdutoTemp(page, nome) {
  return page.evaluate(async (n) => {
    const csrf = document.querySelector('meta[name="csrf-token"]')?.content || ''
    const res  = await fetch('/cadastro/api/produtos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      body: JSON.stringify({ nome: n, unidade: 'un' })
    })
    const data = await res.json()
    return data.id
  }, nome)
}

async function removerProduto(page, id) {
  await page.evaluate(async (pid) => {
    const csrf = document.querySelector('meta[name="csrf-token"]')?.content || ''
    await fetch(`/cadastro/api/produtos/${pid}`, {
      method: 'DELETE', headers: { 'X-CSRF-Token': csrf }
    })
  }, id)
}

// ─── Testes ───────────────────────────────────────────────────────────────────

test.describe('Despença', () => {
  let produtoId = null
  const nomeProduto = `Produto Despença E2E ${Date.now()}`

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    await page.goto('/mercado/despenca')
    produtoId = await criarProdutoTemp(page, nomeProduto)
    await page.close()
  })

  test.afterAll(async ({ browser }) => {
    if (!produtoId) return
    const page = await browser.newPage()
    await page.goto('/mercado/despenca')
    // Remove item da despença caso ainda exista
    await page.evaluate(async (pId) => {
      const csrf  = document.querySelector('meta[name="csrf-token"]')?.content || ''
      const itens = window.__hue?.itens || []
      const item  = itens.find(i => i.produtoId === pId)
      if (item) {
        await fetch(`/mercado/api/despenca/${item.id}`, {
          method: 'DELETE', headers: { 'X-CSRF-Token': csrf }
        })
      }
    }, produtoId)
    await removerProduto(page, produtoId)
    await page.close()
  })

  test.beforeEach(async ({ page }) => {
    await irParaDespenca(page)
    // Garante que o produto não está na despença antes de cada teste
    await page.evaluate(async (pId) => {
      const csrf  = document.querySelector('meta[name="csrf-token"]')?.content || ''
      const itens = window.__hue?.itens || []
      const item  = itens.find(i => i.produtoId === pId)
      if (item) {
        await fetch(`/mercado/api/despenca/${item.id}`, {
          method: 'DELETE', headers: { 'X-CSRF-Token': csrf }
        })
      }
    }, produtoId)
    await page.reload()
    await page.waitForSelector('table')
  })

  test('adiciona item à despença e exibe na tabela', async ({ page }) => {
    await page.getByRole('button', { name: 'Adicionar Item' }).click()
    await page.waitForSelector('#modalAdicionar.show')

    await page.selectOption('#adicionarProdutoId', { label: nomeProduto })
    await page.fill('#adicionarQtd', '5')
    await page.click('#btnConfirmarAdicionar')

    await expect(page.locator('#toastHue')).toContainText('sucesso')
    await expect(page.locator('table tbody')).toContainText(nomeProduto)
    await expect(page.locator('table tbody')).toContainText('5')
  })

  test('somar — adicionar produto já existente soma a quantidade', async ({ page }) => {
    // Adiciona a primeira vez (qtd 5)
    await page.evaluate(async ({ pId, csrf }) => {
      await fetch('/mercado/api/despenca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ produtoId: pId, qtd: '5' })
      })
    }, { pId: produtoId, csrf: await page.evaluate(() => document.querySelector('meta[name="csrf-token"]').content) })
    await page.reload()
    await page.waitForSelector('table')

    // Abre modal adicionar — deve mostrar aviso de "já na despença"
    await page.getByRole('button', { name: 'Adicionar Item' }).click()
    await page.waitForSelector('#modalAdicionar.show')
    await page.selectOption('#adicionarProdutoId', { label: nomeProduto })

    await expect(page.locator('.alert-info')).toContainText('Já na despença')
    await expect(page.locator('.alert-info')).toContainText('somada')

    // Digita quantidade adicional
    await page.fill('#adicionarQtd', '3')
    // Verifica cálculo resultado exibido
    await expect(page.locator('.form-text')).toContainText('Resultado')
    await expect(page.locator('.form-text')).toContainText('8')

    await page.click('#btnConfirmarAdicionar')
    await expect(page.locator('#toastHue')).toContainText('sucesso')
    // Verifica que tabela mostra 8 (soma)
    const linha = page.locator('table tbody tr').filter({ hasText: nomeProduto })
    await expect(linha).toContainText('8')
  })

  test('subtrair — diminui quantidade do item', async ({ page }) => {
    // Setup: adiciona item com qtd 10
    await page.evaluate(async ({ pId, csrf }) => {
      await fetch('/mercado/api/despenca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ produtoId: pId, qtd: '10' })
      })
    }, { pId: produtoId, csrf: await page.evaluate(() => document.querySelector('meta[name="csrf-token"]').content) })
    await page.reload()
    await page.waitForSelector('table')

    const linha = page.locator('table tbody tr').filter({ hasText: nomeProduto })
    await linha.locator('.btn-subtrair-item').click()
    await page.waitForSelector('#modalSubtrair.show')

    await page.fill('#subtrairQtd', '4')
    await page.click('#btnConfirmarSubtrair')

    await expect(page.locator('#toastHue')).toContainText('subtraída')
    await expect(linha).toContainText('6')
  })

  test('editar — altera qtdAtual, qtdMinima e unidade', async ({ page }) => {
    // Setup
    await page.evaluate(async ({ pId, csrf }) => {
      await fetch('/mercado/api/despenca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ produtoId: pId, qtd: '5', unidade: 'kg' })
      })
    }, { pId: produtoId, csrf: await page.evaluate(() => document.querySelector('meta[name="csrf-token"]').content) })
    await page.reload()
    await page.waitForSelector('table')

    const linha = page.locator('table tbody tr').filter({ hasText: nomeProduto })
    await linha.locator('.btn-editar-item').click()
    await page.waitForSelector('#modalEditar.show')

    await page.fill('#editarQtdAtual', '20')
    await page.fill('#editarQtdMinima', '5')
    await page.fill('#editarUnidade', 'L')
    await page.locator('#formEditar button[type="submit"]').click()

    await expect(page.locator('#toastHue')).toContainText('atualizado')
    await expect(linha).toContainText('20')
    await expect(linha).toContainText('5')
  })

  test('excluir — remove item da lista', async ({ page }) => {
    // Setup
    await page.evaluate(async ({ pId, csrf }) => {
      await fetch('/mercado/api/despenca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ produtoId: pId, qtd: '5' })
      })
    }, { pId: produtoId, csrf: await page.evaluate(() => document.querySelector('meta[name="csrf-token"]').content) })
    await page.reload()
    await page.waitForSelector('table')

    const linha = page.locator('table tbody tr').filter({ hasText: nomeProduto })
    await linha.locator('.btn-excluir-item').click()
    await page.waitForSelector('#modalExcluir.show')

    await page.click('#btnConfirmarExclusao')

    await expect(page.locator('#toastHue')).toContainText('removido')
    await expect(page.locator('table tbody')).not.toContainText(nomeProduto)
  })

  test('filtro — busca por nome filtra a tabela', async ({ page }) => {
    // Setup
    await page.evaluate(async ({ pId, csrf }) => {
      await fetch('/mercado/api/despenca', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ produtoId: pId, qtd: '5' })
      })
    }, { pId: produtoId, csrf: await page.evaluate(() => document.querySelector('meta[name="csrf-token"]').content) })
    await page.reload()
    await page.waitForSelector('table')

    await page.fill('input[placeholder="Filtrar..."]', 'xxxxxx_inexistente')
    await expect(page.locator('table tbody')).toContainText('Nenhum item encontrado')

    await page.fill('input[placeholder="Filtrar..."]', nomeProduto.split(' ')[2])
    await expect(page.locator('table tbody')).toContainText(nomeProduto)
  })
})
