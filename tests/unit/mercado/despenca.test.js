/**
 * Testes unitários — CRUD da Despença
 * Prisma completamente mockado; sem conexão com banco.
 */

const INCLUDE = { produto: { select: { id: true, nome: true } } }

const mockPrisma = {
  produto:  { findUnique: jest.fn() },
  despenca: {
    findMany:   jest.fn(),
    findFirst:  jest.fn(),
    findUnique: jest.fn(),
    create:     jest.fn(),
    update:     jest.fn(),
    delete:     jest.fn(),
  }
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request           = require('supertest')
const express           = require('express')
const path              = require('path')
const { generateToken } = require('../../../lib/csrf')

const TEST_CSRF_SECRET = 'hue-unit-despenca-csrf-secret-fixo-12345678901234567890123456789012'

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

function fakeItem(overrides = {}) {
  return {
    id:        1,
    produtoId: 10,
    qtdAtual:  '5.000',
    qtdMinima: '2.000',
    unidade:   'kg',
    produto:   { id: 10, nome: 'Arroz' },
    ...overrides
  }
}

let app
beforeAll(() => { app = makeApp() })
beforeEach(() => jest.clearAllMocks())

// ─── POST /mercado/api/despenca — Adicionar ────────────────────────────────────

describe('POST /mercado/api/despenca', () => {
  test('201 — cria item novo quando produto não está na despença', async () => {
    const produto = { id: 10, nome: 'Arroz', unidade: 'kg' }
    mockPrisma.produto.findUnique.mockResolvedValue(produto)
    mockPrisma.despenca.findFirst.mockResolvedValue(null)
    const created = fakeItem()
    mockPrisma.despenca.create.mockResolvedValue(created)

    const res = await request(app)
      .post('/mercado/api/despenca')
      .send({ produtoId: 10, qtd: '5', unidade: 'kg' })

    expect(res.status).toBe(201)
    expect(res.body.produtoId).toBe(10)
    expect(res.body.qtdAtual).toBe(5)
    expect(res.body.status).toBe('OK')
    expect(mockPrisma.despenca.create).toHaveBeenCalledWith({
      data:    { produtoId: 10, qtdAtual: 5, unidade: 'kg' },
      include: INCLUDE
    })
  })

  test('201 — soma quantidade quando produto já existe na despença', async () => {
    const produto  = { id: 10, nome: 'Arroz', unidade: 'kg' }
    const existing = fakeItem({ qtdAtual: '5.000' })
    const updated  = fakeItem({ qtdAtual: '8.000' })
    mockPrisma.produto.findUnique.mockResolvedValue(produto)
    mockPrisma.despenca.findFirst.mockResolvedValue(existing)
    mockPrisma.despenca.update.mockResolvedValue(updated)

    const res = await request(app)
      .post('/mercado/api/despenca')
      .send({ produtoId: 10, qtd: '3', unidade: 'kg' })

    expect(res.status).toBe(201)
    expect(res.body.qtdAtual).toBe(8)
    expect(mockPrisma.despenca.update).toHaveBeenCalledWith({
      where:   { id: existing.id },
      data:    { qtdAtual: 8, unidade: 'kg' },
      include: INCLUDE
    })
    expect(mockPrisma.despenca.create).not.toHaveBeenCalled()
  })

  test('201 — aceita quantidade com vírgula decimal', async () => {
    const produto = { id: 10, nome: 'Arroz', unidade: 'kg' }
    mockPrisma.produto.findUnique.mockResolvedValue(produto)
    mockPrisma.despenca.findFirst.mockResolvedValue(null)
    mockPrisma.despenca.create.mockResolvedValue(fakeItem({ qtdAtual: '1.500' }))

    const res = await request(app)
      .post('/mercado/api/despenca')
      .send({ produtoId: 10, qtd: '1,5', unidade: 'kg' })

    expect(res.status).toBe(201)
    expect(mockPrisma.despenca.create).toHaveBeenCalledWith({
      data:    { produtoId: 10, qtdAtual: 1.5, unidade: 'kg' },
      include: INCLUDE
    })
  })

  test('400 — produtoId ausente retorna erro', async () => {
    const res = await request(app)
      .post('/mercado/api/despenca')
      .send({ qtd: '1' })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/produto/i)
  })

  test('400 — quantidade zero retorna erro', async () => {
    const produto = { id: 10, nome: 'Arroz', unidade: 'kg' }
    mockPrisma.produto.findUnique.mockResolvedValue(produto)

    const res = await request(app)
      .post('/mercado/api/despenca')
      .send({ produtoId: 10, qtd: '0' })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/maior que zero/i)
  })

  test('400 — quantidade inválida retorna erro', async () => {
    const produto = { id: 10, nome: 'Arroz', unidade: 'kg' }
    mockPrisma.produto.findUnique.mockResolvedValue(produto)

    const res = await request(app)
      .post('/mercado/api/despenca')
      .send({ produtoId: 10, qtd: 'abc' })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/quantidade/i)
  })

  test('404 — produto não encontrado retorna erro', async () => {
    mockPrisma.produto.findUnique.mockResolvedValue(null)

    const res = await request(app)
      .post('/mercado/api/despenca')
      .send({ produtoId: 99, qtd: '1' })
    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/produto/i)
  })
})

// ─── PATCH /mercado/api/despenca/:id/subtrair ─────────────────────────────────

describe('PATCH /mercado/api/despenca/:id/subtrair', () => {
  test('200 — subtrai quantidade normalmente', async () => {
    const existing = fakeItem({ qtdAtual: '5.000' })
    const updated  = fakeItem({ qtdAtual: '3.000' })
    mockPrisma.despenca.findUnique.mockResolvedValue(existing)
    mockPrisma.despenca.update.mockResolvedValue(updated)

    const res = await request(app)
      .patch('/mercado/api/despenca/1/subtrair')
      .send({ qtd: '2' })

    expect(res.status).toBe(200)
    expect(res.body.qtdAtual).toBe(3)
    expect(mockPrisma.despenca.update).toHaveBeenCalledWith({
      where:   { id: 1 },
      data:    { qtdAtual: 3 },
      include: INCLUDE
    })
  })

  test('200 — subtração que ultrapassa zero clamp para 0', async () => {
    const existing = fakeItem({ qtdAtual: '2.000' })
    const updated  = fakeItem({ qtdAtual: '0.000', qtdMinima: '2.000' })
    mockPrisma.despenca.findUnique.mockResolvedValue(existing)
    mockPrisma.despenca.update.mockResolvedValue(updated)

    const res = await request(app)
      .patch('/mercado/api/despenca/1/subtrair')
      .send({ qtd: '10' })

    expect(res.status).toBe(200)
    expect(mockPrisma.despenca.update).toHaveBeenCalledWith({
      where:   { id: 1 },
      data:    { qtdAtual: 0 },
      include: INCLUDE
    })
  })

  test('400 — id inválido retorna erro', async () => {
    const res = await request(app)
      .patch('/mercado/api/despenca/abc/subtrair')
      .send({ qtd: '1' })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('400 — quantidade zero retorna erro', async () => {
    const existing = fakeItem()
    mockPrisma.despenca.findUnique.mockResolvedValue(existing)

    const res = await request(app)
      .patch('/mercado/api/despenca/1/subtrair')
      .send({ qtd: '0' })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/maior que zero/i)
  })

  test('404 — item não encontrado retorna erro', async () => {
    mockPrisma.despenca.findUnique.mockResolvedValue(null)

    const res = await request(app)
      .patch('/mercado/api/despenca/99/subtrair')
      .send({ qtd: '1' })
    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrado/i)
  })
})

// ─── PUT /mercado/api/despenca/:id ────────────────────────────────────────────

describe('PUT /mercado/api/despenca/:id', () => {
  test('200 — atualiza item com qtdAtual, qtdMinima e unidade', async () => {
    const updated = fakeItem({ qtdAtual: '10.000', qtdMinima: '3.000', unidade: 'L' })
    mockPrisma.despenca.update.mockResolvedValue(updated)

    const res = await request(app)
      .put('/mercado/api/despenca/1')
      .send({ qtdAtual: '10', qtdMinima: '3', unidade: 'L' })

    expect(res.status).toBe(200)
    expect(res.body.qtdAtual).toBe(10)
    expect(res.body.qtdMinima).toBe(3)
    expect(mockPrisma.despenca.update).toHaveBeenCalledWith({
      where:   { id: 1 },
      data:    { qtdAtual: 10, qtdMinima: 3, unidade: 'L' },
      include: INCLUDE
    })
  })

  test('200 — qtdMinima vazia resulta em null', async () => {
    const updated = fakeItem({ qtdAtual: '10.000', qtdMinima: null, unidade: null })
    mockPrisma.despenca.update.mockResolvedValue(updated)

    const res = await request(app)
      .put('/mercado/api/despenca/1')
      .send({ qtdAtual: '10', qtdMinima: '', unidade: '' })

    expect(res.status).toBe(200)
    expect(res.body.qtdMinima).toBeNull()
    expect(mockPrisma.despenca.update).toHaveBeenCalledWith({
      where:   { id: 1 },
      data:    { qtdAtual: 10, qtdMinima: null, unidade: null },
      include: INCLUDE
    })
  })

  test('400 — id inválido retorna erro', async () => {
    const res = await request(app)
      .put('/mercado/api/despenca/abc')
      .send({ qtdAtual: '10' })
    expect(res.status).toBe(400)
  })

  test('400 — qtdAtual negativa retorna erro', async () => {
    const res = await request(app)
      .put('/mercado/api/despenca/1')
      .send({ qtdAtual: '-1' })
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/maior ou igual a zero/i)
  })

  test('404 — P2025 retorna 404', async () => {
    const err  = new Error('not found'); err.code = 'P2025'
    mockPrisma.despenca.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/mercado/api/despenca/99')
      .send({ qtdAtual: '10' })
    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrado/i)
  })
})

// ─── DELETE /mercado/api/despenca/:id ─────────────────────────────────────────

describe('DELETE /mercado/api/despenca/:id', () => {
  test('200 — remove item e retorna ok', async () => {
    mockPrisma.despenca.delete.mockResolvedValue({})

    const res = await request(app).delete('/mercado/api/despenca/1')
    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(mockPrisma.despenca.delete).toHaveBeenCalledWith({ where: { id: 1 } })
  })

  test('400 — id inválido retorna erro', async () => {
    const res = await request(app).delete('/mercado/api/despenca/abc')
    expect(res.status).toBe(400)
  })

  test('404 — P2025 retorna 404', async () => {
    const err  = new Error('not found'); err.code = 'P2025'
    mockPrisma.despenca.delete.mockRejectedValue(err)

    const res = await request(app).delete('/mercado/api/despenca/99')
    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrado/i)
  })
})

// ─── _status — computed field ─────────────────────────────────────────────────

describe('Status computation (via adicionar)', () => {
  test('status OK quando qtdAtual > qtdMinima', async () => {
    const produto = { id: 10, nome: 'Arroz', unidade: 'kg' }
    mockPrisma.produto.findUnique.mockResolvedValue(produto)
    mockPrisma.despenca.findFirst.mockResolvedValue(null)
    mockPrisma.despenca.create.mockResolvedValue(fakeItem({ qtdAtual: '5.000', qtdMinima: '2.000' }))

    const res = await request(app)
      .post('/mercado/api/despenca')
      .send({ produtoId: 10, qtd: '5', unidade: 'kg' })

    expect(res.body.status).toBe('OK')
  })

  test('status BAIXO quando qtdAtual < qtdMinima', async () => {
    const produto = { id: 10, nome: 'Arroz', unidade: 'kg' }
    mockPrisma.produto.findUnique.mockResolvedValue(produto)
    mockPrisma.despenca.findFirst.mockResolvedValue(null)
    mockPrisma.despenca.create.mockResolvedValue(fakeItem({ qtdAtual: '1.000', qtdMinima: '2.000' }))

    const res = await request(app)
      .post('/mercado/api/despenca')
      .send({ produtoId: 10, qtd: '1', unidade: 'kg' })

    expect(res.body.status).toBe('BAIXO')
  })

  test('status ESGOTADO quando qtdAtual <= 0', async () => {
    const produto = { id: 10, nome: 'Arroz', unidade: 'kg' }
    mockPrisma.produto.findUnique.mockResolvedValue(produto)
    mockPrisma.despenca.findFirst.mockResolvedValue(null)
    mockPrisma.despenca.create.mockResolvedValue(fakeItem({ qtdAtual: '0.000', qtdMinima: null }))

    // força create a devolver qtdAtual 0 (não pode POST qtd=0, simula update que zerou)
    mockPrisma.despenca.findFirst.mockResolvedValue({ id: 1, qtdAtual: '0.000', produtoId: 10 })
    mockPrisma.despenca.update.mockResolvedValue(fakeItem({ qtdAtual: '0.000', qtdMinima: null }))

    const res = await request(app)
      .post('/mercado/api/despenca')
      .send({ produtoId: 10, qtd: '1', unidade: 'kg' })

    expect(res.body.status).toBe('ESGOTADO')
  })
})
