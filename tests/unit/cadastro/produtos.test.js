/**
 * Testes unitários — CRUD de Produtos
 * Prisma completamente mockado; sem conexão com banco.
 */

const mockPrisma = {
  produto: {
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

const TEST_CSRF_SECRET = 'hue-unit-produtos-csrf-secret-fixo-1234567890123456789012345678901234'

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

// ─── POST /cadastro/api/produtos ──────────────────────────────────────────────

describe('POST /cadastro/api/produtos', () => {
  test('201 — cria produto sem unidade', async () => {
    const produto = { id: 1, nome: 'Arroz 5kg', unidade: null, criadoEm: new Date() }
    mockPrisma.produto.create.mockResolvedValue(produto)

    const res = await request(app)
      .post('/cadastro/api/produtos')
      .send({ nome: 'Arroz 5kg' })

    expect(res.status).toBe(201)
    expect(res.body.nome).toBe('Arroz 5kg')
    expect(mockPrisma.produto.create).toHaveBeenCalledWith({
      data: { nome: 'Arroz 5kg', unidade: null }
    })
  })

  test('201 — cria produto com unidade', async () => {
    const produto = { id: 2, nome: 'Leite', unidade: 'L', criadoEm: new Date() }
    mockPrisma.produto.create.mockResolvedValue(produto)

    const res = await request(app)
      .post('/cadastro/api/produtos')
      .send({ nome: 'Leite', unidade: 'L' })

    expect(res.status).toBe(201)
    expect(res.body.unidade).toBe('L')
    expect(mockPrisma.produto.create).toHaveBeenCalledWith({
      data: { nome: 'Leite', unidade: 'L' }
    })
  })

  test('400 — nome vazio retorna erro de validação', async () => {
    const res = await request(app)
      .post('/cadastro/api/produtos')
      .send({ nome: '   ' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/obrigat/i)
    expect(mockPrisma.produto.create).not.toHaveBeenCalled()
  })

  test('400 — body sem nome retorna erro de validação', async () => {
    const res = await request(app)
      .post('/cadastro/api/produtos')
      .send({ unidade: 'kg' })

    expect(res.status).toBe(400)
    expect(mockPrisma.produto.create).not.toHaveBeenCalled()
  })

  test('409 — nome duplicado (P2002) retorna conflito', async () => {
    const err = Object.assign(new Error(), { code: 'P2002' })
    mockPrisma.produto.create.mockRejectedValue(err)

    const res = await request(app)
      .post('/cadastro/api/produtos')
      .send({ nome: 'Arroz 5kg' })

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/nome/i)
  })
})

// ─── PUT /cadastro/api/produtos/:id ───────────────────────────────────────────

describe('PUT /cadastro/api/produtos/:id', () => {
  test('200 — atualiza nome e unidade', async () => {
    const produto = { id: 1, nome: 'Feijão 1kg', unidade: 'kg', criadoEm: new Date() }
    mockPrisma.produto.update.mockResolvedValue(produto)

    const res = await request(app)
      .put('/cadastro/api/produtos/1')
      .send({ nome: 'Feijão 1kg', unidade: 'kg' })

    expect(res.status).toBe(200)
    expect(res.body.nome).toBe('Feijão 1kg')
    expect(res.body.unidade).toBe('kg')
    expect(mockPrisma.produto.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data:  { nome: 'Feijão 1kg', unidade: 'kg' }
    })
  })

  test('200 — limpa unidade quando enviada vazia', async () => {
    const produto = { id: 1, nome: 'Arroz 5kg', unidade: null, criadoEm: new Date() }
    mockPrisma.produto.update.mockResolvedValue(produto)

    const res = await request(app)
      .put('/cadastro/api/produtos/1')
      .send({ nome: 'Arroz 5kg', unidade: '' })

    expect(res.status).toBe(200)
    expect(mockPrisma.produto.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data:  { nome: 'Arroz 5kg', unidade: null }
    })
  })

  test('400 — nome vazio retorna erro de validação', async () => {
    const res = await request(app)
      .put('/cadastro/api/produtos/1')
      .send({ nome: '' })

    expect(res.status).toBe(400)
    expect(mockPrisma.produto.update).not.toHaveBeenCalled()
  })

  test('400 — id não numérico retorna erro', async () => {
    const res = await request(app)
      .put('/cadastro/api/produtos/abc')
      .send({ nome: 'Qualquer' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('404 — produto não encontrado (P2025)', async () => {
    const err = Object.assign(new Error(), { code: 'P2025' })
    mockPrisma.produto.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/cadastro/api/produtos/999')
      .send({ nome: 'Qualquer' })

    expect(res.status).toBe(404)
  })

  test('409 — nome duplicado (P2002)', async () => {
    const err = Object.assign(new Error(), { code: 'P2002' })
    mockPrisma.produto.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/cadastro/api/produtos/1')
      .send({ nome: 'Arroz 5kg' })

    expect(res.status).toBe(409)
  })
})

// ─── DELETE /cadastro/api/produtos/:id ────────────────────────────────────────

describe('DELETE /cadastro/api/produtos/:id', () => {
  test('200 — exclui produto e retorna ok', async () => {
    mockPrisma.produto.delete.mockResolvedValue({ id: 1 })

    const res = await request(app).delete('/cadastro/api/produtos/1')

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(mockPrisma.produto.delete).toHaveBeenCalledWith({ where: { id: 1 } })
  })

  test('400 — id não numérico retorna erro', async () => {
    const res = await request(app).delete('/cadastro/api/produtos/abc')

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })

  test('404 — produto não encontrado (P2025)', async () => {
    const err = Object.assign(new Error(), { code: 'P2025' })
    mockPrisma.produto.delete.mockRejectedValue(err)

    const res = await request(app).delete('/cadastro/api/produtos/999')

    expect(res.status).toBe(404)
  })

  test('409 — produto em uso (P2003) retorna conflito', async () => {
    const err = Object.assign(new Error(), { code: 'P2003' })
    mockPrisma.produto.delete.mockRejectedValue(err)

    const res = await request(app).delete('/cadastro/api/produtos/1')

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/uso/i)
  })
})
