/**
 * Testes E2E — Compras
 * Roda contra o servidor de homologação (http://localhost:3001).
 * Usa storageState com sessão autenticada (auth.json).
 */

const { test, expect } = require('@playwright/test')

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function irParaCompras(page) {
  await page.goto('/mercado/compras')
  await page.waitForSelector('table')
}

async function getCsrf(page) {
  return page.evaluate(() => document.querySelector('meta[name="csrf-token"]').content)
}

async function criarMercadoTemp(page, nome) {
  const csrf = await getCsrf(page)
  return page.evaluate(async ({ n, c }) => {
    const res  = await fetch('/cadastro/api/mercados', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c },
      body: JSON.stringify({ nome: n })
    })
    const data = await res.json()
    return data.id
  }, { n: nome, c: csrf })
}

async function criarProdutoTemp(page, nome) {
  const csrf = await getCsrf(page)
  return page.evaluate(async ({ n, c }) => {
    const res  = await fetch('/cadastro/api/produtos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c },
      body: JSON.stringify({ nome: n, unidade: 'un' })
    })
    const data = await res.json()
    return data.id
  }, { n: nome, c: csrf })
}

async function removerMercado(page, id) {
  const csrf = await getCsrf(page)
  await page.evaluate(async ({ pid, c }) => {
    await fetch(`/cadastro/api/mercados/${pid}`, {
      method: 'DELETE', headers: { 'X-CSRF-Token': c }
    })
  }, { pid: id, c: csrf })
}

async function removerProduto(page, id) {
  const csrf = await getCsrf(page)
  await page.evaluate(async ({ pid, c }) => {
    await fetch(`/cadastro/api/produtos/${pid}`, {
      method: 'DELETE', headers: { 'X-CSRF-Token': c }
    })
  }, { pid: id, c: csrf })
}

// ─── Testes ───────────────────────────────────────────────────────────────────

test.describe('Compras', () => {
  let mercadoId   = null
  let produtoId   = null
  let nomeMercado = `Mercado E2E Compras ${Date.now()}`
  let nomeProduto = `Produto E2E Compras ${Date.now()}`

  test.beforeAll(async ({ browser }) => {
    const page = await browser.newPage()
    await page.goto('/mercado/compras')
    mercadoId = await criarMercadoTemp(page, nomeMercado)
    produtoId = await criarProdutoTemp(page, nomeProduto)
    await page.close()
  })

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage()
    await page.goto('/mercado/compras')
    const csrf = await getCsrf(page)

    // Remove compras do mercado temp antes de excluir o mercado
    const comprasIds = await page.evaluate((mId) =>
      (window.__hue?.compras || [])
        .filter(cp => cp.mercadoId === mId)
        .map(cp => cp.id)
    , mercadoId)

    for (const id of comprasIds) {
      await page.evaluate(async ({ cid, c }) => {
        await fetch(`/mercado/api/compras/${cid}`, {
          method: 'DELETE', headers: { 'X-CSRF-Token': c }
        })
      }, { cid: id, c: csrf })
    }

    await removerProduto(page, produtoId)
    await removerMercado(page, mercadoId)
    await page.close()
  })

  test('lança uma nova compra e exibe na tabela', async ({ page }) => {
    await irParaCompras(page)
    await page.reload()
    await page.waitForSelector('table')

    await page.getByRole('button', { name: 'Lançar Compra' }).click()
    await page.waitForSelector('#modalNovaCompra.show')

    // Preenche cabeçalho
    await page.selectOption('#modalNovaCompra select[x-model="novaCompra.mercadoId"]',
      { label: nomeMercado })
    await page.locator('#modalNovaCompra select[x-model="novaCompra.formaPagamentoId"]')
      .selectOption({ index: 1 })

    // Seleciona primeiro banco disponível
    const bancoSelect = page.locator('#modalNovaCompra select[x-model="novaCompra.bancoId"]')
    await bancoSelect.selectOption({ index: 1 })

    // Data já vem preenchida com hoje

    // Adiciona item
    await page.locator('#modalNovaCompra select[x-model="itemAtual.produtoId"]')
      .selectOption({ label: nomeProduto })
    await page.locator('#modalNovaCompra input[x-model="itemAtual.qtd"]').fill('2')
    await page.locator('#modalNovaCompra input[x-model="itemAtual.preco"]').fill('15,50')
    await page.locator('#modalNovaCompra button[title="Adicionar item"]').click()

    // Verifica item na tabela interna
    await expect(page.locator('#modalNovaCompra table tbody')).toContainText(nomeProduto)

    // Lança compra
    await page.click('button[type="submit"][form="formNovaCompra"]')
    await expect(page.locator('#toastHue')).toContainText('sucesso')

    // Verifica na tabela principal (primeiro card da página)
    await expect(page.locator('main > .card tbody')).toContainText(nomeMercado)
  })

  test('editar item no modal — altera qtd/preço e volta para compra', async ({ page }) => {
    await irParaCompras(page)

    await page.getByRole('button', { name: 'Lançar Compra' }).click()
    await page.waitForSelector('#modalNovaCompra.show')

    // Preenche cabeçalho
    await page.selectOption('#modalNovaCompra select[x-model="novaCompra.mercadoId"]',
      { label: nomeMercado })
    await page.locator('#modalNovaCompra select[x-model="novaCompra.formaPagamentoId"]')
      .selectOption({ index: 1 })
    await page.locator('#modalNovaCompra select[x-model="novaCompra.bancoId"]')
      .selectOption({ index: 1 })

    // Adiciona item
    await page.locator('#modalNovaCompra select[x-model="itemAtual.produtoId"]')
      .selectOption({ label: nomeProduto })
    await page.locator('#modalNovaCompra input[x-model="itemAtual.qtd"]').fill('1')
    await page.locator('#modalNovaCompra input[x-model="itemAtual.preco"]').fill('10')
    await page.locator('#modalNovaCompra button[title="Adicionar item"]').click()

    // Abre edição do item
    await page.locator('#modalNovaCompra button[title="Editar"]').first().click()
    await page.waitForSelector('#modalEditarItem.show')

    // Altera qtd e preço
    await page.locator('#modalEditarItem input[x-model="editandoItem.qtd"]').fill('5')
    await page.locator('#modalEditarItem input[x-model="editandoItem.preco"]').fill('8')
    await page.locator('#formEditarItem button[type="submit"]').click()

    // Volta para modal de compra
    await page.waitForSelector('#modalNovaCompra.show')
    await expect(page.locator('#modalNovaCompra table tbody')).toContainText('5')
    await expect(page.locator('#modalNovaCompra table tbody')).toContainText('R$ 40')
  })

  test('ver itens — abre modal com detalhes da compra', async ({ page }) => {
    await irParaCompras(page)

    // Precisa de ao menos uma compra — usa a criada no primeiro teste
    const comprasCount = await page.locator('main table tbody tr').count()
    if (comprasCount === 0) test.skip()

    await page.locator('main table tbody tr').first()
      .locator('button[title="Ver itens"]').click()
    await page.waitForSelector('#modalVerItens.show')

    await expect(page.locator('#modalVerItens table thead')).toContainText('Produto')
    await expect(page.locator('#modalVerItens table tbody')).not.toBeEmpty()
  })

  test('excluir — remove compra da lista', async ({ page }) => {
    await irParaCompras(page)

    // Cria uma compra para excluir
    const csrf = await getCsrf(page)
    const bancoId = await page.evaluate(() => window.__hue?.bancos?.[0]?.id)
    const mercadoIdLocal = await page.evaluate(
      (nome) => (window.__hue?.mercados || []).find(m => m.nome === nome)?.id,
      nomeMercado
    )
    const produtoIdLocal = await page.evaluate(
      (nome) => (window.__hue?.produtos || []).find(p => p.nome === nome)?.id,
      nomeProduto
    )

    if (!bancoId || !mercadoIdLocal || !produtoIdLocal) {
      test.skip()
      return
    }

    const compraRes = await page.evaluate(async ({ mId, bId, pId, c }) => {
      const res = await fetch('/mercado/api/compras', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c },
        body: JSON.stringify({
          mercadoId: mId, bancoId: bId, formaPagamento: null,
          data: '2026-05-01', itens: [{ produtoId: pId, qtd: '1', preco: '5' }]
        })
      })
      return res.json()
    }, { mId: mercadoIdLocal, bId: bancoId, pId: produtoIdLocal, c: csrf })

    await page.reload()
    await page.waitForSelector('table')

    // Encontra a linha e exclui
    const linha = page.locator('main table tbody tr')
      .filter({ hasText: nomeMercado }).first()
    await linha.locator('button[title="Excluir"]').click()
    await page.waitForSelector('#modalExcluir.show')

    await expect(page.locator('#modalExcluir')).toContainText(nomeMercado)
    await page.locator('#btnConfirmarExclusao').click()

    await expect(page.locator('#toastHue')).toContainText('excluída')
  })
})
