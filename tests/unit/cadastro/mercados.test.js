/**
 * Testes unitários — CRUD de Mercados
 * Prisma completamente mockado; sem conexão com banco.
 */

const mockPrisma = {
  mercado: {
    findMany: jest.fn(),
    create:   jest.fn(),
    update:   jest.fn(),
    delete:   jest.fn(),
  }
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request           = require('supertest')
const express           = require('express')
const path              = require('path')
const { generateToken } = require('../../../lib/csrf')

const TEST_CSRF_SECRET = 'hue-unit-mercados-csrf-secret-fixo-12345678901234567890123456789012'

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

let app
beforeAll(() => { app = makeApp() })
beforeEach(() => jest.clearAllMocks())

// ─── POST /cadastro/api/mercados ──────────────────────────────────────────────

describe('POST /cadastro/api/mercados', () => {
  test('201 — cria mercado e retorna o objeto criado', async () => {
    const mercado = { id: 1, nome: 'Carrefour', criadoEm: new Date() }
    mockPrisma.mercado.create.mockResolvedValue(mercado)

    const res = await request(app)
      .post('/cadastro/api/mercados')
      .send({ nome: 'Carrefour' })

    expect(res.status).toBe(201)
    expect(res.body.nome).toBe('Carrefour')
    expect(mockPrisma.mercado.create).toHaveBeenCalledWith({ data: { nome: 'Carrefour' } })
  })

  test('400 — nome vazio retorna erro de validação', async () => {
    const res = await request(app)
      .post('/cadastro/api/mercados')
      .send({ nome: '   ' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/obrigat/i)
    expect(mockPrisma.mercado.create).not.toHaveBeenCalled()
  })

  test('400 — body sem nome retorna erro de validação', async () => {
    const res = await request(app)
      .post('/cadastro/api/mercados')
      .send({})

    expect(res.status).toBe(400)
    expect(mockPrisma.mercado.create).not.toHaveBeenCalled()
  })

  test('409 — nome duplicado (P2002) retorna conflito', async () => {
    const err = Object.assign(new Error(), { code: 'P2002' })
    mockPrisma.mercado.create.mockRejectedValue(err)

    const res = await request(app)
      .post('/cadastro/api/mercados')
      .send({ nome: 'Carrefour' })

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/nome/i)
  })
})

// ─── PUT /cadastro/api/mercados/:id ───────────────────────────────────────────

describe('PUT /cadastro/api/mercados/:id', () => {
  test('200 — atualiza nome e retorna mercado atualizado', async () => {
    const mercado = { id: 1, nome: 'Extra', criadoEm: new Date() }
    mockPrisma.mercado.update.mockResolvedValue(mercado)

    const res = await request(app)
      .put('/cadastro/api/mercados/1')
      .send({ nome: 'Extra' })

    expect(res.status).toBe(200)
    expect(res.body.nome).toBe('Extra')
    expect(mockPrisma.mercado.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data:  { nome: 'Extra' }
    })
  })

  test('400 — nome vazio retorna erro de validação', async () => {
    const res = await request(app)
      .put('/cadastro/api/mercados/1')
      .send({ nome: '' })

    expect(res.status).toBe(400)
    expect(mockPrisma.mercado.update).not.toHaveBeenCalled()
  })

  test('400 — id não numérico retorna erro', async () => {
    const res = await request(app)
      .put('/cadastro/api/mercados/abc')
      .send({ nome: 'Qualquer' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('404 — mercado não encontrado (P2025)', async () => {
    const err = Object.assign(new Error(), { code: 'P2025' })
    mockPrisma.mercado.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/cadastro/api/mercados/999')
      .send({ nome: 'Qualquer' })

    expect(res.status).toBe(404)
  })

  test('409 — nome duplicado (P2002)', async () => {
    const err = Object.assign(new Error(), { code: 'P2002' })
    mockPrisma.mercado.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/cadastro/api/mercados/1')
      .send({ nome: 'Carrefour' })

    expect(res.status).toBe(409)
  })
})

// ─── DELETE /cadastro/api/mercados/:id ────────────────────────────────────────

describe('DELETE /cadastro/api/mercados/:id', () => {
  test('200 — exclui mercado e retorna ok', async () => {
    mockPrisma.mercado.delete.mockResolvedValue({ id: 1 })

    const res = await request(app).delete('/cadastro/api/mercados/1')

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(mockPrisma.mercado.delete).toHaveBeenCalledWith({ where: { id: 1 } })
  })

  test('400 — id não numérico retorna erro', async () => {
    const res = await request(app).delete('/cadastro/api/mercados/abc')

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('404 — mercado não encontrado (P2025)', async () => {
    const err = Object.assign(new Error(), { code: 'P2025' })
    mockPrisma.mercado.delete.mockRejectedValue(err)

    const res = await request(app).delete('/cadastro/api/mercados/999')

    expect(res.status).toBe(404)
  })

  test('409 — mercado em uso (P2003) retorna conflito', async () => {
    const err = Object.assign(new Error(), { code: 'P2003' })
    mockPrisma.mercado.delete.mockRejectedValue(err)

    const res = await request(app).delete('/cadastro/api/mercados/1')

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/uso/i)
  })
})
