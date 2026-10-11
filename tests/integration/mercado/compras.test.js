/**
 * Testes de integração — Compras (foco: atualização da despença)
 * Banco usado: DATABASE_URL_TEST (hue_test).
 * Verifica que ao criar uma compra os produtos são somados na despença.
 */

jest.mock('../../../lib/prisma', () => require('../../harness/prisma').createTestPrisma())

const request = require('supertest')
const prisma  = require('../../../lib/prisma')
const { createTestApp } = require('../../harness/app')

let app, banco, mercado, produto1, produto2

beforeAll(async () => {
  app = createTestApp([['/mercado', require('../../../routes/mercado')]])
  banco   = await prisma.banco.create({ data: { nome: `Banco Compras Integ ${Date.now()}` } })
  mercado = await prisma.mercado.create({ data: { nome: `Mercado Compras Integ ${Date.now()}` } })
  produto1 = await prisma.produto.create({ data: { nome: `Prod1 Compras ${Date.now()}`, unidade: 'kg' } })
  produto2 = await prisma.produto.create({ data: { nome: `Prod2 Compras ${Date.now()}`, unidade: null } })

  // Saldo inicial no banco
  await prisma.movimentacao.create({
    data: { bancoId: banco.id, tipo: 'CREDITO', valor: 10000, descricao: 'Saldo inicial', data: new Date() }
  })
})

afterAll(async () => {
  // Remove compras, itens, despença, movimentações, contasVariaveis do mercado/banco de teste
  const compras = await prisma.compra.findMany({ where: { mercadoId: mercado.id } })
  for (const c of compras) {
    await prisma.compraItem.deleteMany({ where: { compraId: c.id } })
    await prisma.movimentacao.deleteMany({ where: { contaVariavelId: c.contaVariavelId } })
    await prisma.compra.delete({ where: { id: c.id } })
    await prisma.contaVariavel.delete({ where: { id: c.contaVariavelId } })
  }
  await prisma.despenca.deleteMany({ where: { produtoId: { in: [produto1.id, produto2.id] } } })
  await prisma.movimentacao.deleteMany({ where: { bancoId: banco.id } })
  await prisma.produto.deleteMany({ where: { id: { in: [produto1.id, produto2.id] } } })
  await prisma.mercado.delete({ where: { id: mercado.id } })
  await prisma.banco.delete({ where: { id: banco.id } })
  await prisma.$disconnect()
})

// ─── Helpers ──────────────────────────────────────────────────────────────────

async function criarCompra(itens) {
  return request(app)
    .post('/mercado/api/compras')
    .send({
      mercadoId: String(mercado.id),
      bancoId:   String(banco.id),
      data:      '2026-05-01',
      itens
    })
}

async function getDespenca(produtoId) {
  return prisma.despenca.findFirst({ where: { produtoId } })
}

// ─── Testes ───────────────────────────────────────────────────────────────────

describe('POST /mercado/api/compras — despença', () => {
  test('cria item na despença quando produto ainda não está lá', async () => {
    const res = await criarCompra([
      { produtoId: String(produto1.id), qtd: '3', preco: '5' }
    ])
    expect(res.status).toBe(201)

    const item = await getDespenca(produto1.id)
    expect(item).not.toBeNull()
    expect(Number(item.qtdAtual)).toBe(3)
    expect(item.unidade).toBe('kg')
  })

  test('soma quantidade quando produto já está na despença', async () => {
    // Compra anterior deixou 3 na despença; agora compra mais 2
    const res = await criarCompra([
      { produtoId: String(produto1.id), qtd: '2', preco: '5' }
    ])
    expect(res.status).toBe(201)

    const item = await getDespenca(produto1.id)
    expect(Number(item.qtdAtual)).toBe(5)  // 3 + 2
  })

  test('cria item com unidade null quando produto não tem unidade', async () => {
    const res = await criarCompra([
      { produtoId: String(produto2.id), qtd: '1', preco: '10' }
    ])
    expect(res.status).toBe(201)

    const item = await getDespenca(produto2.id)
    expect(item).not.toBeNull()
    expect(item.unidade).toBeNull()
  })

  test('atualiza despença de múltiplos produtos na mesma compra', async () => {
    const antes1 = await getDespenca(produto1.id)
    const antes2 = await getDespenca(produto2.id)
    const qtd1Antes = Number(antes1?.qtdAtual ?? 0)
    const qtd2Antes = Number(antes2?.qtdAtual ?? 0)

    const res = await criarCompra([
      { produtoId: String(produto1.id), qtd: '4', preco: '3' },
      { produtoId: String(produto2.id), qtd: '6', preco: '2' }
    ])
    expect(res.status).toBe(201)

    const dep1 = await getDespenca(produto1.id)
    const dep2 = await getDespenca(produto2.id)
    expect(Number(dep1.qtdAtual)).toBe(qtd1Antes + 4)
    expect(Number(dep2.qtdAtual)).toBe(qtd2Antes + 6)
  })

  test('remover compra reverte despença (subtrai quantidade, clamp ≥ 0)', async () => {
    // Garante estado conhecido: cria uma compra com 10 unidades
    const res = await criarCompra([
      { produtoId: String(produto1.id), qtd: '10', preco: '1' }
    ])
    expect(res.status).toBe(201)

    const depAntes = await getDespenca(produto1.id)
    const qtdAntes = Number(depAntes.qtdAtual)

    // Remove a compra
    const delRes = await request(app)
      .delete(`/mercado/api/compras/${res.body.id}`)
    expect(delRes.status).toBe(200)

    const depDepois = await getDespenca(produto1.id)
    expect(Number(depDepois.qtdAtual)).toBe(Math.max(0, qtdAntes - 10))
  })

  test('cria ContaVariavel PAGO e Movimentacao DEBITO além de atualizar despença', async () => {
    const saldoAntes = await prisma.movimentacao.findMany({
      where: { bancoId: banco.id, deletadoEm: null }
    })
    const totalAntes = saldoAntes.reduce((acc, m) =>
      m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)

    const res = await criarCompra([
      { produtoId: String(produto1.id), qtd: '1', preco: '25' }
    ])
    expect(res.status).toBe(201)

    const saldoDepois = await prisma.movimentacao.findMany({
      where: { bancoId: banco.id, deletadoEm: null }
    })
    const totalDepois = saldoDepois.reduce((acc, m) =>
      m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)

    expect(totalDepois).toBeCloseTo(totalAntes - 25, 2)

    const cv = await prisma.contaVariavel.findUnique({ where: { id: res.body.contaVariavelId } })
    expect(cv).not.toBeNull()
    expect(cv.origem).toBe('COMPRA')
    expect(cv.status).toBe('PAGO')
  })
})
