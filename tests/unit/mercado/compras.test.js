/**
 * Testes unitários — CRUD de Compras
 * Prisma completamente mockado; sem conexão com banco.
 */

const INCLUDE = {
  mercado:        { select: { id: true, nome: true } },
  banco:          { select: { id: true, nome: true } },
  formaPagamento: { select: { id: true, nome: true } },
  itens:          {
    orderBy: { id: 'asc' },
    include: { produto: { select: { id: true, nome: true } } }
  }
}

const mockTx = {
  contaVariavel: { create: jest.fn(), delete: jest.fn() },
  movimentacao:  { create: jest.fn(), updateMany: jest.fn() },
  compra:        { create: jest.fn(), delete: jest.fn() },
  despenca:      { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  produto:       { findUnique: jest.fn() }
}

const mockPrisma = {
  mercado:       { findUnique: jest.fn() },
  banco:         { findFirst: jest.fn() },
  compra:        { findMany: jest.fn(), findUnique: jest.fn() },
  movimentacao:  { findMany: jest.fn() },
  $transaction:  jest.fn(fn => fn(mockTx))
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request           = require('supertest')
const express           = require('express')
const path              = require('path')
const { generateToken } = require('../../../lib/csrf')

const TEST_CSRF_SECRET = 'hue-unit-compras-csrf-secret-fixo-1234567890123456789012345678901234'

function makeApp() {
  const app = express()
  app.use(express.json())
  app.use(express.urlencoded({ extended: false }))
  app.use((req, _res, next) => {
    req.session = { usuarioId: 1, csrfSecret: TEST_CSRF_SECRET }
    if (!req.headers['x-csrf-token']) req.headers['x-csrf-token'] = generateToken(req)
    next()
  })
  app.set('view engine', 'ejs')
  app.set('views', path.join(__dirname, '../../../views'))
  app.locals.usuarioNome = 'Teste'
  app.use('/mercado', require('../../../routes/mercado'))
  return app
}

// ── Fixtures ──────────────────────────────────────────────────────────────────

function fakeCompra(overrides = {}) {
  return {
    id:               1,
    mercadoId:        10,
    bancoId:          20,
    formaPagamentoId: 1,
    data:             new Date('2026-05-01'),
    total:            '50.00',
    contaVariavelId:  100,
    mercado:          { id: 10, nome: 'Carrefour' },
    banco:            { id: 20, nome: 'Nubank' },
    formaPagamento:   { id: 1, nome: 'Dinheiro' },
    itens: [
      { id: 1, compraId: 1, produtoId: 5, qtd: '2.000', preco: '10.00', subtotal: '20.00',
        produto: { id: 5, nome: 'Arroz' } },
      { id: 2, compraId: 1, produtoId: 6, qtd: '3.000', preco: '10.00', subtotal: '30.00',
        produto: { id: 6, nome: 'Feijão' } }
    ],
    ...overrides
  }
}

const ITENS_VALIDOS = [
  { produtoId: '5', qtd: '2', preco: '10' },
  { produtoId: '6', qtd: '3', preco: '10' }
]

let app
beforeAll(() => { app = makeApp() })
beforeEach(() => {
  jest.clearAllMocks()
  // Saldo amplo por padrão — o caso de saldo insuficiente é coberto em compras-overdraft.test.js
  mockPrisma.movimentacao.findMany.mockResolvedValue([{ tipo: 'CREDITO', valor: 100000 }])
})

// ─── POST /mercado/api/compras ────────────────────────────────────────────────

describe('POST /mercado/api/compras', () => {
  // Por padrão: sem item na despença e produto com unidade 'un'
  beforeEach(() => {
    mockTx.despenca.findFirst.mockResolvedValue(null)
    mockTx.produto.findUnique.mockResolvedValue({ unidade: 'un' })
    mockTx.despenca.create.mockResolvedValue({})
  })

  test('201 — cria compra e retorna objeto formatado', async () => {
    const compra = fakeCompra()
    mockPrisma.mercado.findUnique.mockResolvedValue({ id: 10, nome: 'Carrefour' })
    mockPrisma.banco.findFirst.mockResolvedValue({ id: 20, nome: 'Nubank' })
    mockTx.contaVariavel.create.mockResolvedValue({ id: 100, valor: 50 })
    mockTx.movimentacao.create.mockResolvedValue({})
    mockTx.compra.create.mockResolvedValue(compra)

    const res = await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: null, data: '2026-05-01', itens: ITENS_VALIDOS })

    expect(res.status).toBe(201)
    expect(res.body.total).toBe(50)
    expect(res.body.mercado.nome).toBe('Carrefour')
    expect(res.body.itens).toHaveLength(2)
    expect(res.body.itens[0].qtd).toBe(2)
    expect(res.body.itens[0].preco).toBe(10)
    expect(res.body.itens[0].subtotal).toBe(20)
  })

  test('201 — aceita formaPagamento como ID numérico', async () => {
    mockPrisma.mercado.findUnique.mockResolvedValue({ id: 10, nome: 'Carrefour' })
    mockPrisma.banco.findFirst.mockResolvedValue({ id: 20, nome: 'Nubank' })
    mockTx.contaVariavel.create.mockResolvedValue({ id: 100 })
    mockTx.movimentacao.create.mockResolvedValue({})
    mockTx.compra.create.mockResolvedValue(fakeCompra({ formaPagamentoId: 2, formaPagamento: { id: 2, nome: 'Cartão Débito' } }))

    const res = await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: 2, data: '2026-05-01', itens: ITENS_VALIDOS })

    expect(res.status).toBe(201)
  })

  test('201 — cria ContaVariavel com origem COMPRA e status PAGO', async () => {
    mockPrisma.mercado.findUnique.mockResolvedValue({ id: 10, nome: 'Carrefour' })
    mockPrisma.banco.findFirst.mockResolvedValue({ id: 20, nome: 'Nubank' })
    mockTx.contaVariavel.create.mockResolvedValue({ id: 100 })
    mockTx.movimentacao.create.mockResolvedValue({})
    mockTx.compra.create.mockResolvedValue(fakeCompra())

    await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: null, data: '2026-05-01', itens: ITENS_VALIDOS })

    expect(mockTx.contaVariavel.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ origem: 'COMPRA', status: 'PAGO', bancoId: 20 })
    }))
  })

  test('201 — cria Movimentacao DEBITO no banco', async () => {
    mockPrisma.mercado.findUnique.mockResolvedValue({ id: 10, nome: 'Carrefour' })
    mockPrisma.banco.findFirst.mockResolvedValue({ id: 20, nome: 'Nubank' })
    mockTx.contaVariavel.create.mockResolvedValue({ id: 100 })
    mockTx.movimentacao.create.mockResolvedValue({})
    mockTx.compra.create.mockResolvedValue(fakeCompra())

    await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: null, data: '2026-05-01', itens: ITENS_VALIDOS })

    expect(mockTx.movimentacao.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tipo: 'DEBITO', bancoId: 20 })
    }))
  })

  test('400 — mercadoId ausente retorna erro', async () => {
    const res = await request(app)
      .post('/mercado/api/compras')
      .send({ bancoId: 20, formaPagamento: null, data: '2026-05-01', itens: ITENS_VALIDOS })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/estabelecimento/i)
  })

  test('400 — bancoId ausente retorna erro', async () => {
    const res = await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, formaPagamento: null, data: '2026-05-01', itens: ITENS_VALIDOS })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/banco/i)
  })

  test('400 — formaPagamento com string inválida retorna erro', async () => {
    const res = await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: 'nao-e-numero', data: '2026-05-01', itens: ITENS_VALIDOS })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/pagamento/i)
  })

  test('400 — lista de itens vazia retorna erro', async () => {
    const res = await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: null, data: '2026-05-01', itens: [] })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/item/i)
  })

  test('400 — item com quantidade zero retorna erro', async () => {
    const res = await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: null, data: '2026-05-01',
        itens: [{ produtoId: '5', qtd: '0', preco: '10' }] })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/quantidade/i)
  })

  test('400 — item com preço zero retorna erro', async () => {
    const res = await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: null, data: '2026-05-01',
        itens: [{ produtoId: '5', qtd: '1', preco: '0' }] })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/preço/i)
  })

  test('404 — mercado não encontrado retorna 404', async () => {
    mockPrisma.mercado.findUnique.mockResolvedValue(null)
    mockPrisma.banco.findFirst.mockResolvedValue({ id: 20, nome: 'Nubank' })

    const res = await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 99, bancoId: 20, formaPagamento: null, data: '2026-05-01', itens: ITENS_VALIDOS })
    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/estabelecimento/i)
  })

  test('404 — banco não encontrado retorna 404', async () => {
    mockPrisma.mercado.findUnique.mockResolvedValue({ id: 10, nome: 'Carrefour' })
    mockPrisma.banco.findFirst.mockResolvedValue(null)

    const res = await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 99, formaPagamento: null, data: '2026-05-01', itens: ITENS_VALIDOS })
    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/banco/i)
  })

  // ── Despença ──────────────────────────────────────────────────────────────

  test('despença — cria novo item quando produto ainda não está na despença', async () => {
    mockPrisma.mercado.findUnique.mockResolvedValue({ id: 10, nome: 'Carrefour' })
    mockPrisma.banco.findFirst.mockResolvedValue({ id: 20, nome: 'Nubank' })
    mockTx.contaVariavel.create.mockResolvedValue({ id: 100, valor: 50 })
    mockTx.movimentacao.create.mockResolvedValue({})
    mockTx.compra.create.mockResolvedValue(fakeCompra())
    mockTx.despenca.findFirst.mockResolvedValue(null)
    mockTx.produto.findUnique.mockResolvedValue({ unidade: 'kg' })
    mockTx.despenca.create.mockResolvedValue({})

    await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: null, data: '2026-05-01', itens: ITENS_VALIDOS })

    // Deve ter criado 2 entradas na despença (uma por produto)
    expect(mockTx.despenca.create).toHaveBeenCalledTimes(2)
    expect(mockTx.despenca.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ produtoId: 5, qtdAtual: 2, unidade: 'kg' })
    }))
    expect(mockTx.despenca.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ produtoId: 6, qtdAtual: 3, unidade: 'kg' })
    }))
  })

  test('despença — soma qtd quando produto já existe na despença', async () => {
    mockPrisma.mercado.findUnique.mockResolvedValue({ id: 10, nome: 'Carrefour' })
    mockPrisma.banco.findFirst.mockResolvedValue({ id: 20, nome: 'Nubank' })
    mockTx.contaVariavel.create.mockResolvedValue({ id: 100, valor: 50 })
    mockTx.movimentacao.create.mockResolvedValue({})
    mockTx.compra.create.mockResolvedValue(fakeCompra())
    // Produto 5 já está na despença com qtd 10
    mockTx.despenca.findFirst
      .mockResolvedValueOnce({ id: 77, produtoId: 5, qtdAtual: '10.000' })
      .mockResolvedValueOnce(null)
    mockTx.produto.findUnique.mockResolvedValue({ unidade: 'un' })
    mockTx.despenca.update.mockResolvedValue({})
    mockTx.despenca.create.mockResolvedValue({})

    await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: null, data: '2026-05-01', itens: ITENS_VALIDOS })

    // Produto 5: atualiza (10 + 2 = 12)
    expect(mockTx.despenca.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 77 },
      data:  { qtdAtual: 12 }
    }))
    // Produto 6: cria novo
    expect(mockTx.despenca.create).toHaveBeenCalledTimes(1)
    expect(mockTx.despenca.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ produtoId: 6, qtdAtual: 3 })
    }))
  })

  test('despença — usa unidade null quando produto não tem unidade definida', async () => {
    mockPrisma.mercado.findUnique.mockResolvedValue({ id: 10, nome: 'Carrefour' })
    mockPrisma.banco.findFirst.mockResolvedValue({ id: 20, nome: 'Nubank' })
    mockTx.contaVariavel.create.mockResolvedValue({ id: 100, valor: 50 })
    mockTx.movimentacao.create.mockResolvedValue({})
    mockTx.compra.create.mockResolvedValue(fakeCompra())
    mockTx.despenca.findFirst.mockResolvedValue(null)
    mockTx.produto.findUnique.mockResolvedValue({ unidade: null })
    mockTx.despenca.create.mockResolvedValue({})

    await request(app)
      .post('/mercado/api/compras')
      .send({ mercadoId: 10, bancoId: 20, formaPagamento: null, data: '2026-05-01',
        itens: [{ produtoId: '5', qtd: '1', preco: '5' }] })

    expect(mockTx.despenca.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ unidade: null })
    }))
  })
})

// ─── DELETE /mercado/api/compras/:id ─────────────────────────────────────────

describe('DELETE /mercado/api/compras/:id', () => {
  test('200 — remove compra e retorna ok', async () => {
    mockPrisma.compra.findUnique.mockResolvedValue({ id: 1, contaVariavelId: 100, itens: [] })
    mockTx.movimentacao.updateMany.mockResolvedValue({ count: 1 })
    mockTx.compra.delete.mockResolvedValue({})
    mockTx.contaVariavel.delete.mockResolvedValue({})

    const res = await request(app).delete('/mercado/api/compras/1')
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
  })

  test('200 — soft-delete da movimentação é chamado antes de deletar', async () => {
    mockPrisma.compra.findUnique.mockResolvedValue({ id: 1, contaVariavelId: 100, itens: [] })
    mockTx.movimentacao.updateMany.mockResolvedValue({ count: 1 })
    mockTx.compra.delete.mockResolvedValue({})
    mockTx.contaVariavel.delete.mockResolvedValue({})

    await request(app).delete('/mercado/api/compras/1')

    expect(mockTx.movimentacao.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { contaVariavelId: 100, deletadoEm: null },
      data:  expect.objectContaining({ deletadoEm: expect.any(Date) })
    }))
    expect(mockTx.compra.delete).toHaveBeenCalledWith({ where: { id: 1 } })
    expect(mockTx.contaVariavel.delete).toHaveBeenCalledWith({ where: { id: 100 } })
  })

  test('200 — reverte despença ao remover compra', async () => {
    mockPrisma.compra.findUnique.mockResolvedValue({
      id: 1, contaVariavelId: 100,
      itens: [{ produtoId: 5, qtd: 3 }, { produtoId: 6, qtd: 2 }]
    })
    mockTx.movimentacao.updateMany.mockResolvedValue({ count: 1 })
    mockTx.despenca.findFirst
      .mockResolvedValueOnce({ id: 10, qtdAtual: 5 })   // produto 5 tem 5 na despença
      .mockResolvedValueOnce({ id: 11, qtdAtual: 1 })   // produto 6 tem 1 (menos que qtd comprada)
    mockTx.despenca.update.mockResolvedValue({})
    mockTx.compra.delete.mockResolvedValue({})
    mockTx.contaVariavel.delete.mockResolvedValue({})

    const res = await request(app).delete('/mercado/api/compras/1')
    expect(res.status).toBe(200)

    expect(mockTx.despenca.update).toHaveBeenCalledWith({ where: { id: 10 }, data: { qtdAtual: 2 } }) // 5 - 3
    expect(mockTx.despenca.update).toHaveBeenCalledWith({ where: { id: 11 }, data: { qtdAtual: 0 } }) // clamp: 1 - 2 → 0
  })

  test('200 — não atualiza despença se produto não está lá', async () => {
    mockPrisma.compra.findUnique.mockResolvedValue({
      id: 1, contaVariavelId: 100,
      itens: [{ produtoId: 5, qtd: 2 }]
    })
    mockTx.movimentacao.updateMany.mockResolvedValue({ count: 1 })
    mockTx.despenca.findFirst.mockResolvedValue(null)
    mockTx.compra.delete.mockResolvedValue({})
    mockTx.contaVariavel.delete.mockResolvedValue({})

    const res = await request(app).delete('/mercado/api/compras/1')
    expect(res.status).toBe(200)
    expect(mockTx.despenca.update).not.toHaveBeenCalled()
  })

  test('400 — id inválido retorna erro', async () => {
    const res = await request(app).delete('/mercado/api/compras/abc')
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('404 — compra não encontrada retorna erro', async () => {
    mockPrisma.compra.findUnique.mockResolvedValue(null)

    const res = await request(app).delete('/mercado/api/compras/99')
    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })
})
