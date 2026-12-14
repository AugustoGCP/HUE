/**
 * Testes unitários — Contas Bancárias
 * Cobre POST /financeiro/api/receitas/:id/lancar
 *      PUT  /financeiro/api/contas-bancarias/:id/conciliar
 * Prisma completamente mockado; sem conexão com banco.
 */

const mockPrisma = {
  banco:             { findMany: jest.fn(), update: jest.fn(), findUnique: jest.fn() },
  receita:           { findFirst: jest.fn() },
  receitaLancamento: { create: jest.fn(), updateMany: jest.fn() },
  movimentacao:      { create: jest.fn(), findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  $transaction:      jest.fn(async (opsOrFn) => {
    if (typeof opsOrFn === 'function') return opsOrFn(mockPrisma)
    return Promise.all(opsOrFn)
  }),
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request           = require('supertest')
const express           = require('express')
const path              = require('path')
const { generateToken } = require('../../../lib/csrf')

const TEST_CSRF_SECRET = 'hue-unit-contasbanc-csrf-secret-fixo-123456789012345678901234567890'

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
  app.use('/financeiro', require('../../../routes/financeiro'))
  return app
}

const receitaMock = { id: 1, descricao: 'Salário', valor: 5000, bancoId: 2, ativa: true }
const lancMock    = { id: 10, receitaId: 1, bancoId: 2, valor: 5000, data: new Date('2026-05-01') }
const movMock     = { id: 20, tipo: 'CREDITO', valor: 5000 }

let app
beforeAll(() => { app = makeApp() })
beforeEach(() => {
  jest.clearAllMocks()
  mockPrisma.banco.findMany.mockResolvedValue([])
  mockPrisma.movimentacao.findMany.mockResolvedValue([])
})

// ─── POST /financeiro/api/receitas/:id/lancar ─────────────────────────────────

describe('POST /financeiro/api/receitas/:id/lancar', () => {

  test('201 — lança com valor padrão da receita e retorna novoSaldo', async () => {
    mockPrisma.receita.findFirst.mockResolvedValue(receitaMock)
    mockPrisma.receitaLancamento.create.mockResolvedValue(lancMock)
    mockPrisma.movimentacao.create.mockResolvedValue(movMock)
    // _saldoBanco chamado após a transação; movimentacao.findMany já mockado com []

    const res = await request(app)
      .post('/financeiro/api/receitas/1/lancar')
      .send({ data: '2026-05-01' })

    expect(res.status).toBe(201)
    expect(res.body.lancamento.receitaId).toBe(1)
    expect(res.body.movimentacao.tipo).toBe('CREDITO')
    expect(res.body.movimentacao.valor).toBe(5000)
    expect(res.body).toHaveProperty('novoSaldo')
    expect(typeof res.body.novoSaldo).toBe('number')
  })

  test('201 — aceita valor customizado', async () => {
    mockPrisma.receita.findFirst.mockResolvedValue(receitaMock)
    mockPrisma.receitaLancamento.create.mockResolvedValue({ ...lancMock, valor: 4500 })
    mockPrisma.movimentacao.create.mockResolvedValue({ ...movMock, valor: 4500 })

    const res = await request(app)
      .post('/financeiro/api/receitas/1/lancar')
      .send({ valor: 4500, data: '2026-05-01' })

    expect(res.status).toBe(201)
    expect(res.body.movimentacao.valor).toBe(4500)
  })

  test('novoSaldo reflete as movimentações existentes do banco', async () => {
    mockPrisma.receita.findFirst.mockResolvedValue(receitaMock)
    mockPrisma.receitaLancamento.create.mockResolvedValue(lancMock)
    mockPrisma.movimentacao.create.mockResolvedValue(movMock)
    // Simula banco com saldo 1000 (um CREDITO de 1000)
    mockPrisma.movimentacao.findMany.mockResolvedValue([
      { tipo: 'CREDITO', valor: 1000 }
    ])

    const res = await request(app)
      .post('/financeiro/api/receitas/1/lancar')
      .send({ data: '2026-05-01' })

    expect(res.status).toBe(201)
    expect(res.body.novoSaldo).toBeCloseTo(1000)
  })

  test('400 — data ausente', async () => {
    const res = await request(app)
      .post('/financeiro/api/receitas/1/lancar')
      .send({ valor: 5000 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/data/i)
  })

  test('400 — valor zero', async () => {
    mockPrisma.receita.findFirst.mockResolvedValue(receitaMock)

    const res = await request(app)
      .post('/financeiro/api/receitas/1/lancar')
      .send({ valor: 0, data: '2026-05-01' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/valor/i)
  })

  test('400 — valor negativo', async () => {
    mockPrisma.receita.findFirst.mockResolvedValue(receitaMock)

    const res = await request(app)
      .post('/financeiro/api/receitas/1/lancar')
      .send({ valor: -100, data: '2026-05-01' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/valor/i)
  })

  test('400 — id não numérico', async () => {
    const res = await request(app)
      .post('/financeiro/api/receitas/abc/lancar')
      .send({ data: '2026-05-01' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('404 — receita não encontrada', async () => {
    mockPrisma.receita.findFirst.mockResolvedValue(null)

    const res = await request(app)
      .post('/financeiro/api/receitas/999/lancar')
      .send({ data: '2026-05-01' })

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('404 — receita inativa (ativa: false)', async () => {
    mockPrisma.receita.findFirst.mockResolvedValue(null) // findFirst com ativa:true retorna null

    const res = await request(app)
      .post('/financeiro/api/receitas/1/lancar')
      .send({ data: '2026-05-01' })

    expect(res.status).toBe(404)
  })

  test('cria ReceitaLancamento e Movimentacao com os dados corretos', async () => {
    mockPrisma.receita.findFirst.mockResolvedValue(receitaMock)
    mockPrisma.receitaLancamento.create.mockResolvedValue(lancMock)
    mockPrisma.movimentacao.create.mockResolvedValue(movMock)

    await request(app)
      .post('/financeiro/api/receitas/1/lancar')
      .send({ data: '2026-05-01' })

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1)

    const lancArgs = mockPrisma.receitaLancamento.create.mock.calls[0][0].data
    expect(lancArgs.receitaId).toBe(1)
    expect(lancArgs.bancoId).toBe(2)

    const movArgs = mockPrisma.movimentacao.create.mock.calls[0][0].data
    expect(movArgs.tipo).toBe('CREDITO')
    expect(movArgs.bancoId).toBe(2)
    expect(movArgs.descricao).toBe('Salário')
  })
})

// ─── PUT /financeiro/api/contas-bancarias/:id/conciliar ───────────────────────

describe('PUT /financeiro/api/contas-bancarias/:id/conciliar', () => {

  test('200 — atualiza saldoReal do banco', async () => {
    mockPrisma.banco.update.mockResolvedValue({ id: 1, saldoReal: 3500, saldoRealEm: new Date() })

    const res = await request(app)
      .put('/financeiro/api/contas-bancarias/1/conciliar')
      .send({ saldoReal: 3500 })

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.saldoReal).toBe(3500)
  })

  test('200 — aceita saldo negativo', async () => {
    mockPrisma.banco.update.mockResolvedValue({ id: 1, saldoReal: -200, saldoRealEm: new Date() })

    const res = await request(app)
      .put('/financeiro/api/contas-bancarias/1/conciliar')
      .send({ saldoReal: -200 })

    expect(res.status).toBe(200)
    expect(res.body.saldoReal).toBe(-200)
  })

  test('200 — aceita saldo zero', async () => {
    mockPrisma.banco.update.mockResolvedValue({ id: 1, saldoReal: 0, saldoRealEm: new Date() })

    const res = await request(app)
      .put('/financeiro/api/contas-bancarias/1/conciliar')
      .send({ saldoReal: 0 })

    expect(res.status).toBe(200)
    expect(res.body.saldoReal).toBe(0)
  })

  test('400 — saldoReal ausente', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-bancarias/1/conciliar')
      .send({})

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/saldo/i)
  })

  test('400 — saldoReal não numérico', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-bancarias/1/conciliar')
      .send({ saldoReal: 'abc' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/inválido/i)
  })

  test('400 — id não numérico', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-bancarias/xyz/conciliar')
      .send({ saldoReal: 100 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('404 — banco não encontrado (P2025)', async () => {
    const err = new Error('Not found')
    err.code  = 'P2025'
    mockPrisma.banco.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/financeiro/api/contas-bancarias/999/conciliar')
      .send({ saldoReal: 100 })

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrado/i)
  })

  test('chama banco.update com os campos corretos', async () => {
    mockPrisma.banco.update.mockResolvedValue({ id: 5, saldoReal: 1000, saldoRealEm: new Date() })

    await request(app)
      .put('/financeiro/api/contas-bancarias/5/conciliar')
      .send({ saldoReal: 1000 })

    expect(mockPrisma.banco.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 5 },
        data:  expect.objectContaining({ saldoReal: 1000 })
      })
    )
  })
})

// ─── DELETE /financeiro/api/movimentacoes/:id ─────────────────────────────────

describe('DELETE /financeiro/api/movimentacoes/:id', () => {
  const movFull = { id: 1, bancoId: 2, tipo: 'CREDITO', valor: 5000, deletadoEm: null }

  test('200 — soft-deleta e retorna bancoId/valor/tipo/novoSaldo', async () => {
    mockPrisma.movimentacao.findFirst.mockResolvedValue(movFull)
    mockPrisma.movimentacao.update.mockResolvedValue({ ...movFull, deletadoEm: new Date() })
    mockPrisma.receitaLancamento.updateMany.mockResolvedValue({ count: 1 })

    const res = await request(app).delete('/financeiro/api/movimentacoes/1')

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.bancoId).toBe(2)
    expect(res.body.valor).toBe(5000)
    expect(res.body.tipo).toBe('CREDITO')
    expect(res.body).toHaveProperty('novoSaldo')
    expect(typeof res.body.novoSaldo).toBe('number')
  })

  test('novoSaldo após exclusão reflete saldo recalculado do banco', async () => {
    mockPrisma.movimentacao.findFirst.mockResolvedValue(movFull)
    mockPrisma.movimentacao.update.mockResolvedValue({ ...movFull, deletadoEm: new Date() })
    mockPrisma.receitaLancamento.updateMany.mockResolvedValue({ count: 1 })
    // Após soft-delete, _saldoBanco encontra um DEBITO de 200
    mockPrisma.movimentacao.findMany.mockResolvedValue([
      { tipo: 'DEBITO', valor: 200 }
    ])

    const res = await request(app).delete('/financeiro/api/movimentacoes/1')

    expect(res.status).toBe(200)
    expect(res.body.novoSaldo).toBeCloseTo(-200)
  })

  test('200 — chama movimentacao.update e receitaLancamento.updateMany', async () => {
    mockPrisma.movimentacao.findFirst.mockResolvedValue(movFull)
    mockPrisma.movimentacao.update.mockResolvedValue({ ...movFull, deletadoEm: new Date() })
    mockPrisma.receitaLancamento.updateMany.mockResolvedValue({ count: 1 })

    await request(app).delete('/financeiro/api/movimentacoes/1')

    expect(mockPrisma.movimentacao.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 1 } })
    )
    expect(mockPrisma.receitaLancamento.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ movimentacaoId: 1 }) })
    )
  })

  test('404 — movimentação não encontrada', async () => {
    mockPrisma.movimentacao.findFirst.mockResolvedValue(null)

    const res = await request(app).delete('/financeiro/api/movimentacoes/999')

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('400 — id não numérico', async () => {
    const res = await request(app).delete('/financeiro/api/movimentacoes/abc')

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })
})
