/**
 * Testes unitários — CRUD de Categorias
 * Prisma é completamente mockado; nenhuma conexão com banco.
 */

const mockPrisma = {
  categoria: {
    findMany: jest.fn(),
    create:   jest.fn(),
    update:   jest.fn(),
    delete:   jest.fn(),
  },
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request            = require('supertest')
const express            = require('express')
const path               = require('path')
const { generateToken }  = require('../../../lib/csrf')

const TEST_CSRF_SECRET = 'hue-unit-categorias-csrf-secret-fixo-123456789012345678901234567890'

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

// ─── POST /cadastro/api/categorias ───────────────────────────────────────────

describe('POST /cadastro/api/categorias', () => {
  test('201 — cria categoria e retorna o objeto criado', async () => {
    const cat = { id: 1, nome: 'Alimentação', criadoEm: new Date() }
    mockPrisma.categoria.create.mockResolvedValue(cat)

    const res = await request(app)
      .post('/cadastro/api/categorias')
      .send({ nome: 'Alimentação' })

    expect(res.status).toBe(201)
    expect(res.body.nome).toBe('Alimentação')
    expect(mockPrisma.categoria.create).toHaveBeenCalledWith({ data: { nome: 'Alimentação' } })
  })

  test('400 — nome vazio retorna erro de validação', async () => {
    const res = await request(app)
      .post('/cadastro/api/categorias')
      .send({ nome: '   ' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/obrigat/i)
    expect(mockPrisma.categoria.create).not.toHaveBeenCalled()
  })

  test('400 — body sem nome retorna erro de validação', async () => {
    const res = await request(app)
      .post('/cadastro/api/categorias')
      .send({})

    expect(res.status).toBe(400)
    expect(mockPrisma.categoria.create).not.toHaveBeenCalled()
  })

  test('409 — nome duplicado (P2002) retorna conflito', async () => {
    const err = Object.assign(new Error(), { code: 'P2002' })
    mockPrisma.categoria.create.mockRejectedValue(err)

    const res = await request(app)
      .post('/cadastro/api/categorias')
      .send({ nome: 'Alimentação' })

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/já existe/i)
  })
})

// ─── PUT /cadastro/api/categorias/:id ────────────────────────────────────────

describe('PUT /cadastro/api/categorias/:id', () => {
  test('200 — atualiza nome e retorna categoria atualizada', async () => {
    const cat = { id: 1, nome: 'Moradia', criadoEm: new Date() }
    mockPrisma.categoria.update.mockResolvedValue(cat)

    const res = await request(app)
      .put('/cadastro/api/categorias/1')
      .send({ nome: 'Moradia' })

    expect(res.status).toBe(200)
    expect(res.body.nome).toBe('Moradia')
    expect(mockPrisma.categoria.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data:  { nome: 'Moradia' },
    })
  })

  test('400 — nome vazio retorna erro de validação', async () => {
    const res = await request(app)
      .put('/cadastro/api/categorias/1')
      .send({ nome: '' })

    expect(res.status).toBe(400)
    expect(mockPrisma.categoria.update).not.toHaveBeenCalled()
  })

  test('400 — id não numérico retorna erro', async () => {
    const res = await request(app)
      .put('/cadastro/api/categorias/abc')
      .send({ nome: 'Qualquer' })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
    expect(mockPrisma.categoria.update).not.toHaveBeenCalled()
  })

  test('404 — categoria não encontrada (P2025)', async () => {
    const err = Object.assign(new Error(), { code: 'P2025' })
    mockPrisma.categoria.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/cadastro/api/categorias/999')
      .send({ nome: 'Qualquer' })

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('409 — nome duplicado (P2002)', async () => {
    const err = Object.assign(new Error(), { code: 'P2002' })
    mockPrisma.categoria.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/cadastro/api/categorias/1')
      .send({ nome: 'Alimentação' })

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/já existe/i)
  })
})

// ─── DELETE /cadastro/api/categorias/:id ─────────────────────────────────────

describe('DELETE /cadastro/api/categorias/:id', () => {
  test('200 — exclui categoria e retorna ok', async () => {
    mockPrisma.categoria.delete.mockResolvedValue({ id: 1 })

    const res = await request(app).delete('/cadastro/api/categorias/1')

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(mockPrisma.categoria.delete).toHaveBeenCalledWith({ where: { id: 1 } })
  })

  test('400 — id não numérico retorna erro', async () => {
    const res = await request(app).delete('/cadastro/api/categorias/abc')

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
    expect(mockPrisma.categoria.delete).not.toHaveBeenCalled()
  })

  test('404 — categoria não encontrada (P2025)', async () => {
    const err = Object.assign(new Error(), { code: 'P2025' })
    mockPrisma.categoria.delete.mockRejectedValue(err)

    const res = await request(app).delete('/cadastro/api/categorias/999')

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('409 — categoria em uso (P2003) bloqueia exclusão', async () => {
    const err = Object.assign(new Error(), { code: 'P2003' })
    mockPrisma.categoria.delete.mockRejectedValue(err)

    const res = await request(app).delete('/cadastro/api/categorias/1')

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/em uso/i)
  })

  test('delete é hard delete — nunca chama categoria.update', async () => {
    mockPrisma.categoria.delete.mockResolvedValue({ id: 1 })

    await request(app).delete('/cadastro/api/categorias/1')

    expect(mockPrisma.categoria.update).not.toHaveBeenCalled()
  })
})
