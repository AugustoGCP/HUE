/**
 * Testes unitários — Contas Fixas
 * Cobre POST   /financeiro/api/contas-fixas          (criar sem banco, sem saldo)
 *      PUT    /financeiro/api/contas-fixas/:id       (atualizar)
 *      DELETE /financeiro/api/contas-fixas/:id       (remover)
 *      PATCH  /financeiro/api/contas-fixas/:id/baixa (dar baixa com banco + saldo)
 * Prisma completamente mockado; sem conexão com banco.
 */

const mockPrisma = {
  contaFixa:    { findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn(), findMany: jest.fn() },
  movimentacao: { findMany: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
  banco:        { findMany: jest.fn() },
  categoria:    { findMany: jest.fn() },
  $transaction: jest.fn(async (opsOrFn) => {
    if (typeof opsOrFn === 'function') return opsOrFn(mockPrisma)
    return Promise.all(opsOrFn)
  }),
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request = require('supertest')
const express = require('express')
const path    = require('path')
const { generateToken } = require('../../../lib/csrf')

const TEST_CSRF_SECRET = 'unit-test-csrf-secret-fixo-12345678901234567890123456789012'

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

const cfMock = {
  id: 1, descricao: 'Energia', valor: 450, vencimento: 10,
  recorrencia: 'MENSAL', status: 'PENDENTE', bancoId: null, categoriaId: 3,
  banco:     null,
  categoria: { id: 3, nome: 'Infraestrutura' }
}
const cfPagoMock    = { ...cfMock, status: 'PAGO', bancoId: 2, banco: { id: 2, nome: 'Itaú' } }
const movDebitoMock = { id: 99, tipo: 'DEBITO', valor: 450, bancoId: 2, contaFixaId: 1 }

let app
beforeAll(() => { app = makeApp() })
beforeEach(() => {
  jest.clearAllMocks()
  mockPrisma.contaFixa.findMany.mockResolvedValue([])
  mockPrisma.banco.findMany.mockResolvedValue([])
  mockPrisma.categoria.findMany.mockResolvedValue([])
  // Saldo padrão = 10.000 (usado por darBaixa)
  mockPrisma.movimentacao.findMany.mockResolvedValue([{ tipo: 'CREDITO', valor: 10000 }])
  mockPrisma.movimentacao.create.mockResolvedValue(movDebitoMock)
})

// ─── POST /financeiro/api/contas-fixas ────────────────────────────────────────

describe('POST /financeiro/api/contas-fixas', () => {

  test('201 — cria conta fixa com dados válidos', async () => {
    mockPrisma.contaFixa.create.mockResolvedValue(cfMock)

    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL', categoriaId: 3 })

    expect(res.status).toBe(201)
    expect(res.body.id).toBe(1)
    expect(res.body.descricao).toBe('Energia')
  })

  test('201 — cria sem categoria (categoriaId null)', async () => {
    mockPrisma.contaFixa.create.mockResolvedValue({ ...cfMock, categoriaId: null, categoria: null })

    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(201)
  })

  test('não cria Movimentacao nem chama $transaction ao criar', async () => {
    mockPrisma.contaFixa.create.mockResolvedValue(cfMock)

    await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL' })

    expect(mockPrisma.$transaction).not.toHaveBeenCalled()
    expect(mockPrisma.movimentacao.create).not.toHaveBeenCalled()
  })

  test('status inicial é PENDENTE (não verifica saldo ao criar)', async () => {
    mockPrisma.movimentacao.findMany.mockResolvedValue([]) // banco zerado — não deve bloquear
    mockPrisma.contaFixa.create.mockResolvedValue(cfMock)

    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(201)
  })

  test('400 — descrição ausente', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ valor: 450, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/descri/i)
  })

  test('400 — valor zero', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Energia', valor: 0, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/valor/i)
  })

  test('400 — valor negativo', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Energia', valor: -100, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/valor/i)
  })

  test('400 — vencimento 0 (fora do range)', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Energia', valor: 450, vencimento: 0, recorrencia: 'MENSAL' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/vencimento/i)
  })

  test('400 — vencimento 32 (fora do range)', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Energia', valor: 450, vencimento: 32, recorrencia: 'MENSAL' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/vencimento/i)
  })

  test('400 — recorrência inválida', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'ANUAL' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/recorr/i)
  })

  test('403 — sem token CSRF', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .set('X-CSRF-Token', 'invalido')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(403)
  })

  test('chama contaFixa.create com os dados corretos (sem bancoId)', async () => {
    mockPrisma.contaFixa.create.mockResolvedValue(cfMock)

    await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL', categoriaId: 3 })

    const args = mockPrisma.contaFixa.create.mock.calls[0][0].data
    expect(args.descricao).toBe('Energia')
    expect(args.valor).toBe(450)
    expect(args.vencimento).toBe(10)
    expect(args.recorrencia).toBe('MENSAL')
    expect(args.categoriaId).toBe(3)
    expect(args).not.toHaveProperty('bancoId')
  })
})

// ─── PUT /financeiro/api/contas-fixas/:id ─────────────────────────────────────

describe('PUT /financeiro/api/contas-fixas/:id', () => {

  test('200 — atualiza conta fixa', async () => {
    mockPrisma.contaFixa.update.mockResolvedValue({ ...cfMock, descricao: 'Energia Atualizada' })

    const res = await request(app)
      .put('/financeiro/api/contas-fixas/1')
      .send({ descricao: 'Energia Atualizada', valor: 500, vencimento: 15, recorrencia: 'MENSAL' })

    expect(res.status).toBe(200)
    expect(res.body.descricao).toBe('Energia Atualizada')
  })

  test('200 — atualiza status para VENCIDO', async () => {
    mockPrisma.contaFixa.update.mockResolvedValue({ ...cfMock, status: 'VENCIDO' })

    const res = await request(app)
      .put('/financeiro/api/contas-fixas/1')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL', status: 'VENCIDO' })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('VENCIDO')
  })

  test('400 — id não numérico', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-fixas/abc')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('400 — status inválido', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-fixas/1')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL', status: 'PAGO_PARCIAL' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/status/i)
  })

  test('404 — conta fixa não encontrada (P2025)', async () => {
    const err  = new Error('Not found')
    err.code   = 'P2025'
    mockPrisma.contaFixa.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/financeiro/api/contas-fixas/999')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('403 — sem token CSRF', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-fixas/1')
      .set('X-CSRF-Token', 'invalido')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(403)
  })

  test('chama contaFixa.update com where.id correto', async () => {
    mockPrisma.contaFixa.update.mockResolvedValue(cfMock)

    await request(app)
      .put('/financeiro/api/contas-fixas/1')
      .send({ descricao: 'Energia', valor: 450, vencimento: 10, recorrencia: 'MENSAL' })

    expect(mockPrisma.contaFixa.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 1 } })
    )
  })
})

// ─── PATCH /financeiro/api/contas-fixas/:id/baixa ────────────────────────────

describe('PATCH /financeiro/api/contas-fixas/:id/baixa', () => {

  test('200 — dar baixa com saldo suficiente', async () => {
    mockPrisma.contaFixa.findUnique.mockResolvedValue(cfMock)
    mockPrisma.contaFixa.update.mockResolvedValue(cfPagoMock)

    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/1/baixa')
      .send({ bancoId: 2 })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('PAGO')
    expect(res.body.bancoId).toBe(2)
  })

  test('cria Movimentacao DEBITO na mesma transação ao dar baixa', async () => {
    mockPrisma.contaFixa.findUnique.mockResolvedValue(cfMock)
    mockPrisma.contaFixa.update.mockResolvedValue(cfPagoMock)

    await request(app)
      .patch('/financeiro/api/contas-fixas/1/baixa')
      .send({ bancoId: 2 })

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1)
    const movArgs = mockPrisma.movimentacao.create.mock.calls[0][0].data
    expect(movArgs.tipo).toBe('DEBITO')
    expect(movArgs.valor).toBe(450)
    expect(movArgs.bancoId).toBe(2)
    expect(movArgs.contaFixaId).toBe(1)
  })

  test('200 — saldo exatamente igual ao valor (limite)', async () => {
    mockPrisma.movimentacao.findMany.mockResolvedValue([{ tipo: 'CREDITO', valor: 450 }])
    mockPrisma.contaFixa.findUnique.mockResolvedValue(cfMock)
    mockPrisma.contaFixa.update.mockResolvedValue(cfPagoMock)

    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/1/baixa')
      .send({ bancoId: 2 })

    expect(res.status).toBe(200)
  })

  test('400 — saldo insuficiente (banco zerado)', async () => {
    mockPrisma.movimentacao.findMany.mockResolvedValue([])
    mockPrisma.contaFixa.findUnique.mockResolvedValue(cfMock)

    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/1/baixa')
      .send({ bancoId: 2 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/saldo insuficiente/i)
  })

  test('400 — saldo insuficiente (saldo menor que o valor)', async () => {
    mockPrisma.movimentacao.findMany.mockResolvedValue([{ tipo: 'CREDITO', valor: 100 }])
    mockPrisma.contaFixa.findUnique.mockResolvedValue(cfMock)

    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/1/baixa')
      .send({ bancoId: 2 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/saldo insuficiente/i)
  })

  test('mensagem de saldo insuficiente inclui o saldo disponível', async () => {
    mockPrisma.movimentacao.findMany.mockResolvedValue([{ tipo: 'CREDITO', valor: 200 }])
    mockPrisma.contaFixa.findUnique.mockResolvedValue(cfMock)

    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/1/baixa')
      .send({ bancoId: 2 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toContain('200,00')
  })

  test('400 — banco ausente', async () => {
    mockPrisma.contaFixa.findUnique.mockResolvedValue(cfMock)

    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/1/baixa')
      .send({})

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/banco/i)
  })

  test('400 — conta já está paga', async () => {
    mockPrisma.contaFixa.findUnique.mockResolvedValue(cfPagoMock)

    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/1/baixa')
      .send({ bancoId: 2 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/já está paga/i)
  })

  test('404 — conta não encontrada', async () => {
    mockPrisma.contaFixa.findUnique.mockResolvedValue(null)

    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/999/baixa')
      .send({ bancoId: 2 })

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('400 — id não numérico', async () => {
    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/abc/baixa')
      .send({ bancoId: 2 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('403 — sem token CSRF', async () => {
    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/1/baixa')
      .set('X-CSRF-Token', 'invalido')
      .send({ bancoId: 2 })

    expect(res.status).toBe(403)
  })
})

// ─── DELETE /financeiro/api/contas-fixas/:id ──────────────────────────────────

describe('DELETE /financeiro/api/contas-fixas/:id', () => {

  test('200 — remove conta fixa existente', async () => {
    mockPrisma.contaFixa.findUnique.mockResolvedValue(cfMock)
    mockPrisma.movimentacao.updateMany.mockResolvedValue({ count: 1 })
    mockPrisma.contaFixa.delete.mockResolvedValue(cfMock)

    const res = await request(app).delete('/financeiro/api/contas-fixas/1')

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
  })

  test('soft-deleta movimentacoes vinculadas ao excluir', async () => {
    mockPrisma.contaFixa.findUnique.mockResolvedValue(cfMock)
    mockPrisma.movimentacao.updateMany.mockResolvedValue({ count: 1 })
    mockPrisma.contaFixa.delete.mockResolvedValue(cfMock)

    await request(app).delete('/financeiro/api/contas-fixas/1')

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1)
    const updateManyArgs = mockPrisma.movimentacao.updateMany.mock.calls[0][0]
    expect(updateManyArgs.where.contaFixaId).toBe(1)
    expect(updateManyArgs.where.deletadoEm).toBe(null)
    expect(updateManyArgs.data).toHaveProperty('deletadoEm')
  })

  test('404 — conta fixa não encontrada', async () => {
    mockPrisma.contaFixa.findUnique.mockResolvedValue(null)

    const res = await request(app).delete('/financeiro/api/contas-fixas/999')

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('400 — id não numérico', async () => {
    const res = await request(app).delete('/financeiro/api/contas-fixas/abc')

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('403 — sem token CSRF', async () => {
    const res = await request(app)
      .delete('/financeiro/api/contas-fixas/1')
      .set('X-CSRF-Token', 'invalido')

    expect(res.status).toBe(403)
  })
})
