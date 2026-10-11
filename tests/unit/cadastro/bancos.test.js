/**
 * Testes unitários — CRUD de Bancos
 * Prisma é completamente mockado; nenhuma conexão com banco.
 */

const mockPrisma = {
  banco: {
    findMany: jest.fn(),
    create:   jest.fn(),
    update:   jest.fn(),
  },
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request            = require('supertest')
const express            = require('express')
const path               = require('path')
const { generateToken }  = require('../../../lib/csrf')

const TEST_CSRF_SECRET = 'hue-unit-bancos-csrf-secret-fixo-1234567890123456789012345678901234'

function makeApp() {
  const app = express()
  app.use(express.json())
  app.use(express.urlencoded({ extended: false }))
  app.use((req, _res, next) => {
    req.session = { usuarioId: 1, csrfSecret: TEST_CSRF_SECRET }
    // Auto-injeta CSRF válido para que o middleware não bloqueie testes de lógica
    if (!req.headers['x-csrf-token']) req.headers['x-csrf-token'] = generateToken(req)
    next()
  })
  app.set('view engine', 'ejs')
  app.set('views', path.join(__dirname, '../../../views'))
  app.locals.usuarioNome = 'Teste'
  app.use('/cadastro', require('../../../routes/cadastro'))
  return app
}

let app
beforeAll(() => { app = makeApp() })
beforeEach(() => jest.clearAllMocks())

// ─── POST /cadastro/api/bancos ────────────────────────────────────────────────

describe('POST /cadastro/api/bancos', () => {
  test('201 — cria banco e retorna o objeto criado', async () => {
    const banco = { id: 1, nome: 'Nubank', criadoEm: new Date(), deletadoEm: null }
    mockPrisma.banco.create.mockResolvedValue(banco)

    const res = await request(app)
      .post('/cadastro/api/bancos')
      .send({ nome: 'Nubank' })

    expect(res.status).toBe(201)
    expect(res.body.nome).toBe('Nubank')
    expect(mockPrisma.banco.create).toHaveBeenCalledWith({ data: { nome: 'Nubank' } })
  })

  test('400 — nome vazio retorna erro de validação', async () => {
    const res = await request(app)
      .post('/cadastro/api/bancos')
      .send({ nome: '   ' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/obrigat/i)
    expect(mockPrisma.banco.create).not.toHaveBeenCalled()
  })

  test('400 — body sem nome retorna erro de validação', async () => {
    const res = await request(app)
      .post('/cadastro/api/bancos')
      .send({})

    expect(res.status).toBe(400)
    expect(mockPrisma.banco.create).not.toHaveBeenCalled()
  })

  test('409 — nome duplicado (P2002) retorna conflito', async () => {
    const err = Object.assign(new Error(), { code: 'P2002' })
    mockPrisma.banco.create.mockRejectedValue(err)

    const res = await request(app)
      .post('/cadastro/api/bancos')
      .send({ nome: 'Nubank' })

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/nome/i)
  })
})

// ─── PUT /cadastro/api/bancos/:id ─────────────────────────────────────────────

describe('PUT /cadastro/api/bancos/:id', () => {
  test('200 — atualiza nome e retorna banco atualizado', async () => {
    const banco = { id: 1, nome: 'Itaú', criadoEm: new Date(), deletadoEm: null }
    mockPrisma.banco.update.mockResolvedValue(banco)

    const res = await request(app)
      .put('/cadastro/api/bancos/1')
      .send({ nome: 'Itaú' })

    expect(res.status).toBe(200)
    expect(res.body.nome).toBe('Itaú')
    expect(mockPrisma.banco.update).toHaveBeenCalledWith({
      where: { id: 1, deletadoEm: null },
      data:  { nome: 'Itaú' },
    })
  })

  test('400 — nome vazio retorna erro de validação', async () => {
    const res = await request(app)
      .put('/cadastro/api/bancos/1')
      .send({ nome: '' })

    expect(res.status).toBe(400)
    expect(mockPrisma.banco.update).not.toHaveBeenCalled()
  })

  test('404 — banco não encontrado (P2025)', async () => {
    const err = Object.assign(new Error(), { code: 'P2025' })
    mockPrisma.banco.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/cadastro/api/bancos/999')
      .send({ nome: 'Qualquer' })

    expect(res.status).toBe(404)
  })

  test('409 — nome duplicado (P2002)', async () => {
    const err = Object.assign(new Error(), { code: 'P2002' })
    mockPrisma.banco.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/cadastro/api/bancos/1')
      .send({ nome: 'Nubank' })

    expect(res.status).toBe(409)
  })
})

// ─── DELETE /cadastro/api/bancos/:id ──────────────────────────────────────────

describe('DELETE /cadastro/api/bancos/:id', () => {
  test('200 — soft delete: chama update com deletadoEm', async () => {
    mockPrisma.banco.update.mockResolvedValue({ id: 1 })

    const res = await request(app).delete('/cadastro/api/bancos/1')

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)

    const chamada = mockPrisma.banco.update.mock.calls[0][0]
    expect(chamada.where).toEqual({ id: 1, deletadoEm: null })
    expect(chamada.data.deletadoEm).toBeInstanceOf(Date)
  })

  test('404 — banco não encontrado (P2025)', async () => {
    const err = Object.assign(new Error(), { code: 'P2025' })
    mockPrisma.banco.update.mockRejectedValue(err)

    const res = await request(app).delete('/cadastro/api/bancos/999')

    expect(res.status).toBe(404)
  })

  test('soft delete não apaga registro — apenas seta deletadoEm', async () => {
    mockPrisma.banco.update.mockResolvedValue({ id: 2, deletadoEm: new Date() })

    await request(app).delete('/cadastro/api/bancos/2')

    // Confirma que nunca chama banco.delete (hard delete)
    expect(mockPrisma.banco.delete).toBeUndefined()
    expect(mockPrisma.banco.update).toHaveBeenCalledTimes(1)
  })
})
