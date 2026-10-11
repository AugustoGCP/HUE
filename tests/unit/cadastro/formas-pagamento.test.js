/**
 * Testes unitários — CRUD de Formas de Pagamento
 * Prisma completamente mockado; sem conexão com banco.
 */

const mockPrisma = {
  formaPagamento: {
    findMany:  jest.fn(),
    create:    jest.fn(),
    update:    jest.fn(),
    delete:    jest.fn()
  }
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request           = require('supertest')
const express           = require('express')
const path              = require('path')
const { generateToken } = require('../../../lib/csrf')

const TEST_CSRF_SECRET = 'hue-unit-fp-csrf-secret-fixo-123456789012345678901234567890123456'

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
  app.use('/cadastro', require('../../../routes/cadastro'))
  return app
}

function prismaError(code) {
  const e = new Error(`Prisma error ${code}`)
  e.code = code
  return e
}

let app
beforeAll(() => { app = makeApp() })
beforeEach(() => jest.clearAllMocks())

// ─── POST /cadastro/api/formas-pagamento ──────────────────────────────────────

describe('POST /cadastro/api/formas-pagamento', () => {
  test('201 — cria e retorna nova forma de pagamento', async () => {
    mockPrisma.formaPagamento.create.mockResolvedValue({ id: 1, nome: 'Dinheiro' })

    const res = await request(app)
      .post('/cadastro/api/formas-pagamento')
      .send({ nome: 'Dinheiro' })

    expect(res.status).toBe(201)
    expect(res.body.id).toBe(1)
    expect(res.body.nome).toBe('Dinheiro')
  })

  test('201 — trim do nome antes de salvar', async () => {
    mockPrisma.formaPagamento.create.mockResolvedValue({ id: 2, nome: 'PIX' })

    await request(app)
      .post('/cadastro/api/formas-pagamento')
      .send({ nome: '  PIX  ' })

    expect(mockPrisma.formaPagamento.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: { nome: 'PIX' } })
    )
  })

  test('400 — nome vazio retorna erro', async () => {
    const res = await request(app)
      .post('/cadastro/api/formas-pagamento')
      .send({ nome: '' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/nome/i)
  })

  test('400 — nome ausente retorna erro', async () => {
    const res = await request(app)
      .post('/cadastro/api/formas-pagamento')
      .send({})

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/nome/i)
  })

  test('409 — nome duplicado retorna conflito', async () => {
    mockPrisma.formaPagamento.create.mockRejectedValue(prismaError('P2002'))

    const res = await request(app)
      .post('/cadastro/api/formas-pagamento')
      .send({ nome: 'Dinheiro' })

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/já existe/i)
  })
})

// ─── PUT /cadastro/api/formas-pagamento/:id ───────────────────────────────────

describe('PUT /cadastro/api/formas-pagamento/:id', () => {
  test('200 — atualiza e retorna forma de pagamento', async () => {
    mockPrisma.formaPagamento.update.mockResolvedValue({ id: 1, nome: 'Cartão Débito' })

    const res = await request(app)
      .put('/cadastro/api/formas-pagamento/1')
      .send({ nome: 'Cartão Débito' })

    expect(res.status).toBe(200)
    expect(res.body.nome).toBe('Cartão Débito')
  })

  test('400 — ID inválido retorna erro', async () => {
    const res = await request(app)
      .put('/cadastro/api/formas-pagamento/abc')
      .send({ nome: 'PIX' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('400 — nome vazio retorna erro', async () => {
    const res = await request(app)
      .put('/cadastro/api/formas-pagamento/1')
      .send({ nome: '' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/nome/i)
  })

  test('404 — ID inexistente retorna não encontrado', async () => {
    mockPrisma.formaPagamento.update.mockRejectedValue(prismaError('P2025'))

    const res = await request(app)
      .put('/cadastro/api/formas-pagamento/999')
      .send({ nome: 'X' })

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('409 — nome duplicado retorna conflito', async () => {
    mockPrisma.formaPagamento.update.mockRejectedValue(prismaError('P2002'))

    const res = await request(app)
      .put('/cadastro/api/formas-pagamento/1')
      .send({ nome: 'Dinheiro' })

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/já existe/i)
  })
})

// ─── DELETE /cadastro/api/formas-pagamento/:id ────────────────────────────────

describe('DELETE /cadastro/api/formas-pagamento/:id', () => {
  test('200 — remove e retorna ok', async () => {
    mockPrisma.formaPagamento.delete.mockResolvedValue({ id: 1 })

    const res = await request(app)
      .delete('/cadastro/api/formas-pagamento/1')

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
  })

  test('400 — ID inválido retorna erro', async () => {
    const res = await request(app)
      .delete('/cadastro/api/formas-pagamento/xyz')

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('404 — ID inexistente retorna não encontrado', async () => {
    mockPrisma.formaPagamento.delete.mockRejectedValue(prismaError('P2025'))

    const res = await request(app)
      .delete('/cadastro/api/formas-pagamento/999')

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('409 — em uso retorna conflito', async () => {
    mockPrisma.formaPagamento.delete.mockRejectedValue(prismaError('P2003'))

    const res = await request(app)
      .delete('/cadastro/api/formas-pagamento/1')

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/em uso/i)
  })
})
