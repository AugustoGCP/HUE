/**
 * Testes unitários — Contas Variáveis
 * Cobre POST   /financeiro/api/contas-variaveis
 *      PUT    /financeiro/api/contas-variaveis/:id
 *      DELETE /financeiro/api/contas-variaveis/:id
 *      PATCH  /financeiro/api/contas-variaveis/:id/baixa
 * Prisma completamente mockado; sem conexão com banco.
 */

const mockPrisma = {
  contaVariavel: { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn(), findMany: jest.fn() },
  movimentacao:  { findMany: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
  banco:         { findMany: jest.fn() },
  categoria:     { findMany: jest.fn() },
  $transaction:  jest.fn(async (opsOrFn) => {
    if (typeof opsOrFn === 'function') return opsOrFn(mockPrisma)
    return Promise.all(opsOrFn)
  }),
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request = require('supertest')
const express = require('express')
const path    = require('path')
const { generateToken } = require('../../../lib/csrf')

const TEST_CSRF_SECRET = 'unit-test-cv-csrf-secret-fixo-1234567890123456789012345678'

function makeApp() {
  const app = express()
  app.use(express.json())
  app.use(express.urlencoded({ extended: false }))
  app.use((req, _res, next) => {
    req.session = { usuarioId: 1, csrfSecret: TEST_CSRF_SECRET }
    req.headers['x-csrf-token'] = req.headers['x-csrf-token'] || generateToken(req)
    next()
  })
  app.set('view engine', 'ejs')
  app.set('views', path.join(__dirname, '../../../views'))
  app.locals.usuarioNome = 'Teste'
  app.use('/financeiro', require('../../../routes/financeiro'))
  return app
}

const cvMock = {
  id: 1, descricao: 'Almoço', valor: 35, data: new Date('2026-05-01'),
  origem: 'MANUAL', status: 'PENDENTE', bancoId: 2, categoriaId: 3,
  banco:     { id: 2, nome: 'Nubank' },
  categoria: { id: 3, nome: 'Alimentação' }
}
const movDebitoMock = { id: 99, tipo: 'DEBITO', valor: 35, bancoId: 2, contaVariavelId: 1 }

let app
beforeAll(() => { app = makeApp() })
beforeEach(() => {
  jest.clearAllMocks()
  mockPrisma.contaVariavel.findMany.mockResolvedValue([])
  mockPrisma.banco.findMany.mockResolvedValue([])
  mockPrisma.categoria.findMany.mockResolvedValue([])
  // Saldo padrão suficiente
  mockPrisma.movimentacao.findMany.mockResolvedValue([{ tipo: 'CREDITO', valor: 10000 }])
  mockPrisma.movimentacao.create.mockResolvedValue(movDebitoMock)
})

// ─── POST /financeiro/api/contas-variaveis ────────────────────────────────────

describe('POST /financeiro/api/contas-variaveis', () => {

  test('201 — cria com dados válidos', async () => {
    mockPrisma.contaVariavel.create.mockResolvedValue(cvMock)

    const res = await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ descricao: 'Almoço', valor: 35, data: '2026-05-01', bancoId: 2, categoriaId: 3 })

    expect(res.status).toBe(201)
    expect(res.body.descricao).toBe('Almoço')
    expect(res.body.status).toBe('PENDENTE')
  })

  test('201 — cria sem categoria', async () => {
    mockPrisma.contaVariavel.create.mockResolvedValue({ ...cvMock, categoriaId: null, categoria: null })

    const res = await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ descricao: 'Almoço', valor: 35, data: '2026-05-01', bancoId: 2 })

    expect(res.status).toBe(201)
  })

  test('NÃO cria movimentacao ao criar (deducão só ocorre no dar baixa)', async () => {
    mockPrisma.contaVariavel.create.mockResolvedValue(cvMock)

    await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ descricao: 'Almoço', valor: 35, data: '2026-05-01', bancoId: 2 })

    expect(mockPrisma.movimentacao.create).not.toHaveBeenCalled()
    expect(mockPrisma.$transaction).not.toHaveBeenCalled()
  })

  test('400 — descrição ausente', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ valor: 35, data: '2026-05-01', bancoId: 2 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/descri/i)
  })

  test('400 — valor zero', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ descricao: 'Almoço', valor: 0, data: '2026-05-01', bancoId: 2 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/valor/i)
  })

  test('400 — data ausente', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ descricao: 'Almoço', valor: 35, bancoId: 2 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/data/i)
  })

  test('400 — banco ausente', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ descricao: 'Almoço', valor: 35, data: '2026-05-01' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/banco/i)
  })

  test('403 — sem token CSRF', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-variaveis')
      .set('X-CSRF-Token', 'invalido')
      .send({ descricao: 'Almoço', valor: 35, data: '2026-05-01', bancoId: 2 })

    expect(res.status).toBe(403)
  })
})

// ─── PUT /financeiro/api/contas-variaveis/:id ─────────────────────────────────

describe('PUT /financeiro/api/contas-variaveis/:id', () => {

  test('200 — atualiza conta variável', async () => {
    mockPrisma.contaVariavel.update.mockResolvedValue({ ...cvMock, descricao: 'Jantar' })

    const res = await request(app)
      .put('/financeiro/api/contas-variaveis/1')
      .send({ descricao: 'Jantar', valor: 50, data: '2026-05-02', bancoId: 2 })

    expect(res.status).toBe(200)
    expect(res.body.descricao).toBe('Jantar')
  })

  test('400 — id não numérico', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-variaveis/abc')
      .send({ descricao: 'Almoço', valor: 35, data: '2026-05-01', bancoId: 2 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('404 — não encontrada (P2025)', async () => {
    const err = new Error('Not found'); err.code = 'P2025'
    mockPrisma.contaVariavel.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/financeiro/api/contas-variaveis/999')
      .send({ descricao: 'Almoço', valor: 35, data: '2026-05-01', bancoId: 2 })

    expect(res.status).toBe(404)
  })

  test('403 — sem token CSRF', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-variaveis/1')
      .set('X-CSRF-Token', 'invalido')
      .send({ descricao: 'Almoço', valor: 35, data: '2026-05-01', bancoId: 2 })

    expect(res.status).toBe(403)
  })
})

// ─── DELETE /financeiro/api/contas-variaveis/:id ──────────────────────────────

describe('DELETE /financeiro/api/contas-variaveis/:id', () => {

  test('200 — remove conta variável', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue(cvMock)
    mockPrisma.movimentacao.updateMany.mockResolvedValue({ count: 0 })
    mockPrisma.contaVariavel.delete.mockResolvedValue(cvMock)

    const res = await request(app).delete('/financeiro/api/contas-variaveis/1')

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
  })

  test('soft-deleta movimentacoes vinculadas ao excluir', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue(cvMock)
    mockPrisma.movimentacao.updateMany.mockResolvedValue({ count: 1 })
    mockPrisma.contaVariavel.delete.mockResolvedValue(cvMock)

    await request(app).delete('/financeiro/api/contas-variaveis/1')

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1)
    const updateArgs = mockPrisma.movimentacao.updateMany.mock.calls[0][0]
    expect(updateArgs.where.contaVariavelId).toBe(1)
    expect(updateArgs.data).toHaveProperty('deletadoEm')
  })

  test('404 — não encontrada', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue(null)

    const res = await request(app).delete('/financeiro/api/contas-variaveis/999')

    expect(res.status).toBe(404)
  })

  test('403 — sem token CSRF', async () => {
    const res = await request(app)
      .delete('/financeiro/api/contas-variaveis/1')
      .set('X-CSRF-Token', 'invalido')

    expect(res.status).toBe(403)
  })
})

// ─── PATCH /financeiro/api/contas-variaveis/:id/baixa ─────────────────────────

describe('PATCH /financeiro/api/contas-variaveis/:id/baixa', () => {

  test('200 — dá baixa e muda status para PAGO', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue(cvMock)
    mockPrisma.contaVariavel.update.mockResolvedValue({ ...cvMock, status: 'PAGO' })

    const res = await request(app).patch('/financeiro/api/contas-variaveis/1/baixa')

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('PAGO')
  })

  test('cria Movimentacao DEBITO na baixa', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue(cvMock)
    mockPrisma.contaVariavel.update.mockResolvedValue({ ...cvMock, status: 'PAGO' })

    await request(app).patch('/financeiro/api/contas-variaveis/1/baixa')

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1)
    const movArgs = mockPrisma.movimentacao.create.mock.calls[0][0].data
    expect(movArgs.tipo).toBe('DEBITO')
    expect(movArgs.valor).toBe(35)
    expect(movArgs.bancoId).toBe(2)
    expect(movArgs.contaVariavelId).toBe(1)
  })

  test('400 — já está paga', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue({ ...cvMock, status: 'PAGO' })

    const res = await request(app).patch('/financeiro/api/contas-variaveis/1/baixa')

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/já está paga/i)
  })

  test('400 — saldo insuficiente (banco zerado)', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue(cvMock)
    mockPrisma.movimentacao.findMany.mockResolvedValue([])

    const res = await request(app).patch('/financeiro/api/contas-variaveis/1/baixa')

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/saldo insuficiente/i)
  })

  test('400 — saldo insuficiente (saldo menor que valor)', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue({ ...cvMock, valor: 500 })
    mockPrisma.movimentacao.findMany.mockResolvedValue([{ tipo: 'CREDITO', valor: 100 }])

    const res = await request(app).patch('/financeiro/api/contas-variaveis/1/baixa')

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/saldo insuficiente/i)
  })

  test('a mensagem de saldo insuficiente inclui o disponível', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue({ ...cvMock, valor: 500 })
    mockPrisma.movimentacao.findMany.mockResolvedValue([{ tipo: 'CREDITO', valor: 200 }])

    const res = await request(app).patch('/financeiro/api/contas-variaveis/1/baixa')

    expect(res.status).toBe(400)
    expect(res.body.erro).toContain('200,00')
  })

  test('200 — saldo exatamente igual ao valor (limite)', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue(cvMock) // valor 35
    mockPrisma.movimentacao.findMany.mockResolvedValue([{ tipo: 'CREDITO', valor: 35 }])
    mockPrisma.contaVariavel.update.mockResolvedValue({ ...cvMock, status: 'PAGO' })

    const res = await request(app).patch('/financeiro/api/contas-variaveis/1/baixa')

    expect(res.status).toBe(200)
  })

  test('404 — conta não encontrada', async () => {
    mockPrisma.contaVariavel.findUnique.mockResolvedValue(null)

    const res = await request(app).patch('/financeiro/api/contas-variaveis/999/baixa')

    expect(res.status).toBe(404)
  })

  test('400 — id não numérico', async () => {
    const res = await request(app).patch('/financeiro/api/contas-variaveis/abc/baixa')

    expect(res.status).toBe(400)
  })

  test('403 — sem token CSRF', async () => {
    const res = await request(app)
      .patch('/financeiro/api/contas-variaveis/1/baixa')
      .set('X-CSRF-Token', 'invalido')

    expect(res.status).toBe(403)
  })
})
