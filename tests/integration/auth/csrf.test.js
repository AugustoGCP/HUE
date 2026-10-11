/**
 * Testes de integração — Enforcement CSRF nas rotas de Cadastro
 *
 * Testa que o csrfMiddleware rejeita mutations sem token válido
 * e permite mutations com token correto.
 *
 * Prisma é completamente mockado — não requer banco de dados.
 */

const mockPrisma = {
  banco: {
    create: jest.fn(),
    update: jest.fn(),
  },
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request            = require('supertest')
const express            = require('express')
const { generateToken }  = require('../../../lib/csrf')

const TEST_SECRET = 'hue-csrf-integration-test-secret-fixo-12345678901234567890123456'

// App sem auto-injeção de CSRF — simula o app real para testar enforcement
function makeApp(sessionOverrides = {}) {
  const app = express()
  app.use(express.json())
  app.use(express.urlencoded({ extended: false }))
  app.use((req, _res, next) => {
    req.session = { usuarioId: 1, csrfSecret: TEST_SECRET, ...sessionOverrides }
    next()
  })
  app.use('/cadastro', require('../../../routes/cadastro'))
  return app
}

// Gera token válido para TEST_SECRET sem side-effects
function validToken() {
  const fakeReq = { session: { csrfSecret: TEST_SECRET } }
  return generateToken(fakeReq)
}

let app
beforeAll(() => { app = makeApp() })
beforeEach(() => jest.clearAllMocks())

// ─── POST /cadastro/api/bancos ────────────────────────────────────────────────

describe('POST /cadastro/api/bancos — CSRF', () => {
  test('403 — sem nenhum token CSRF', async () => {
    const res = await request(app)
      .post('/cadastro/api/bancos')
      .set('Content-Type', 'application/json')
      .send({ nome: 'Banco X' })

    expect(res.status).toBe(403)
    expect(res.body.erro).toMatch(/csrf/i)
    expect(mockPrisma.banco.create).not.toHaveBeenCalled()
  })

  test('403 — token CSRF inválido (hex errado)', async () => {
    const res = await request(app)
      .post('/cadastro/api/bancos')
      .set('Content-Type', 'application/json')
      .set('X-CSRF-Token', 'f'.repeat(64)) // formato correto, valor errado
      .send({ nome: 'Banco X' })

    expect(res.status).toBe(403)
    expect(mockPrisma.banco.create).not.toHaveBeenCalled()
  })

  test('403 — token CSRF com comprimento errado', async () => {
    const res = await request(app)
      .post('/cadastro/api/bancos')
      .set('Content-Type', 'application/json')
      .set('X-CSRF-Token', 'abc123')
      .send({ nome: 'Banco X' })

    expect(res.status).toBe(403)
    expect(mockPrisma.banco.create).not.toHaveBeenCalled()
  })

  test('201 — token CSRF válido no header X-CSRF-Token processa normalmente', async () => {
    const banco = { id: 1, nome: 'Banco X', criadoEm: new Date(), deletadoEm: null }
    mockPrisma.banco.create.mockResolvedValue(banco)

    const res = await request(app)
      .post('/cadastro/api/bancos')
      .set('Content-Type', 'application/json')
      .set('X-CSRF-Token', validToken())
      .send({ nome: 'Banco X' })

    expect(res.status).toBe(201)
    expect(mockPrisma.banco.create).toHaveBeenCalledTimes(1)
  })

  test('201 — token CSRF válido no body (_csrf) processa normalmente', async () => {
    const banco = { id: 2, nome: 'Banco Y', criadoEm: new Date(), deletadoEm: null }
    mockPrisma.banco.create.mockResolvedValue(banco)

    const res = await request(app)
      .post('/cadastro/api/bancos')
      .send({ nome: 'Banco Y', _csrf: validToken() })

    expect(res.status).toBe(201)
    expect(mockPrisma.banco.create).toHaveBeenCalledTimes(1)
  })

  test('403 — sessão sem csrfSecret (nova sessão não inicializada)', async () => {
    const appSemSecret = makeApp({ csrfSecret: undefined })

    const res = await request(appSemSecret)
      .post('/cadastro/api/bancos')
      .set('Content-Type', 'application/json')
      .set('X-CSRF-Token', validToken()) // token de outro secret
      .send({ nome: 'Banco Z' })

    expect(res.status).toBe(403)
  })
})

// ─── PUT /cadastro/api/bancos/:id ─────────────────────────────────────────────

describe('PUT /cadastro/api/bancos/:id — CSRF', () => {
  test('403 — sem token CSRF', async () => {
    const res = await request(app)
      .put('/cadastro/api/bancos/1')
      .set('Content-Type', 'application/json')
      .send({ nome: 'Novo Nome' })

    expect(res.status).toBe(403)
    expect(mockPrisma.banco.update).not.toHaveBeenCalled()
  })

  test('200 — token CSRF válido processa normalmente', async () => {
    mockPrisma.banco.update.mockResolvedValue({ id: 1, nome: 'Novo Nome', deletadoEm: null })

    const res = await request(app)
      .put('/cadastro/api/bancos/1')
      .set('Content-Type', 'application/json')
      .set('X-CSRF-Token', validToken())
      .send({ nome: 'Novo Nome' })

    expect(res.status).toBe(200)
    expect(mockPrisma.banco.update).toHaveBeenCalledTimes(1)
  })
})

// ─── DELETE /cadastro/api/bancos/:id ──────────────────────────────────────────

describe('DELETE /cadastro/api/bancos/:id — CSRF', () => {
  test('403 — sem token CSRF', async () => {
    const res = await request(app).delete('/cadastro/api/bancos/1')

    expect(res.status).toBe(403)
    expect(mockPrisma.banco.update).not.toHaveBeenCalled()
  })

  test('200 — token CSRF válido no header processa normalmente', async () => {
    mockPrisma.banco.update.mockResolvedValue({ id: 1, deletadoEm: new Date() })

    const res = await request(app)
      .delete('/cadastro/api/bancos/1')
      .set('X-CSRF-Token', validToken())

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
  })
})

// Nota: a isenção de GET está coberta nos testes unitários do csrfMiddleware
// (tests/unit/auth/csrf.test.js → "GET/HEAD/OPTIONS passam sem validação")
