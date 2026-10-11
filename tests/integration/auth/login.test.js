/**
 * Testes de integração — Rotas de autenticação (GET/POST /login)
 *
 * Testa o rendering EJS do login e o enforcement de CSRF no POST /login.
 * Usa express-session real (MemoryStore) para simular o fluxo completo.
 * Prisma é mockado para evitar conexão com banco.
 */

const mockPrisma = {
  usuario: {
    findUnique: jest.fn(),
    update:     jest.fn(),
  },
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const request           = require('supertest')
const express           = require('express')
const session           = require('express-session')
const path              = require('path')
const { generateToken } = require('../../../lib/csrf')

function makeAuthApp() {
  const app = express()
  app.use(express.json())
  app.use(express.urlencoded({ extended: false }))

  // MemoryStore — sem PostgreSQL
  app.use(session({
    secret:            'test-session-secret',
    resave:            false,
    saveUninitialized: false,
    name:              'hue.sid',
    cookie:            { httpOnly: true, sameSite: 'strict' }
  }))

  app.set('view engine', 'ejs')
  app.set('views', path.join(__dirname, '../../../views'))

  // Locals antes das rotas — replica o comportamento do app.js real
  app.use((req, res, next) => {
    res.locals.usuarioNome = req.session.usuarioNome || null
    res.locals.csrfToken   = generateToken(req)
    next()
  })

  app.use('/', require('../../../routes/auth'))
  return app
}

let app
let agent  // agent mantém cookies entre requests (simula browser)

beforeAll(() => { app = makeAuthApp() })
beforeEach(() => {
  agent = request.agent(app)
  jest.clearAllMocks()
})

// ─── GET /login ───────────────────────────────────────────────────────────────

describe('GET /login', () => {
  test('renderiza 200 com campo _csrf no HTML', async () => {
    const res = await agent.get('/login')

    expect(res.status).toBe(200)
    expect(res.text).toContain('name="_csrf"')
    expect(res.text).toContain('value="')
  })

  test('campo _csrf contém token hex de 64 chars', async () => {
    const res = await agent.get('/login')

    const match = res.text.match(/name="_csrf"\s+value="([0-9a-f]{64})"/)
    expect(match).not.toBeNull()
    expect(match[1]).toHaveLength(64)
  })

  test('redireciona para /dashboard se já autenticado', async () => {
    // Injeta sessão autenticada diretamente via middleware de override
    const appAuth = express()
    appAuth.use(express.urlencoded({ extended: false }))
    appAuth.use(session({ secret: 'x', resave: false, saveUninitialized: false }))
    appAuth.use((req, _res, next) => { req.session.usuarioId = 1; next() })
    appAuth.use((req, res, next) => {
      res.locals.csrfToken = generateToken(req)
      next()
    })
    appAuth.set('view engine', 'ejs')
    appAuth.set('views', path.join(__dirname, '../../../views'))
    appAuth.use('/', require('../../../routes/auth'))

    const res = await request(appAuth).get('/login')
    expect(res.status).toBe(302)
    expect(res.headers.location).toBe('/dashboard')
  })
})

// ─── POST /login — CSRF ───────────────────────────────────────────────────────

describe('POST /login — CSRF', () => {
  test('403 ao postar sem token CSRF', async () => {
    // Primeiro GET para criar a sessão e o csrfSecret
    await agent.get('/login')

    const res = await agent
      .post('/login')
      .send({ email: 'admin@hue.local', senha: 'qualquer' })
      // sem _csrf

    expect(res.status).toBe(403)
    expect(mockPrisma.usuario.findUnique).not.toHaveBeenCalled()
  })

  test('403 ao postar com token CSRF inválido', async () => {
    await agent.get('/login')

    const res = await agent
      .post('/login')
      .send({ email: 'admin@hue.local', senha: 'qualquer', _csrf: 'f'.repeat(64) })

    expect(res.status).toBe(403)
    expect(mockPrisma.usuario.findUnique).not.toHaveBeenCalled()
  })

  test('processa login com token CSRF válido (credenciais inválidas → re-render)', async () => {
    // GET popula csrfSecret na sessão e retorna o token no HTML
    const getRes = await agent.get('/login')
    const match  = getRes.text.match(/name="_csrf"\s+value="([0-9a-f]{64})"/)
    const token  = match[1]

    mockPrisma.usuario.findUnique.mockResolvedValue(null) // usuário inexistente

    const res = await agent
      .post('/login')
      .send({ email: 'naoexiste@hue.local', senha: 'qualquer', _csrf: token })

    // Com CSRF válido, chega ao handler → re-renderiza com erro
    expect(res.status).toBe(200)
    expect(res.text).toContain('inválid')
    expect(mockPrisma.usuario.findUnique).toHaveBeenCalledTimes(1)
  })

  test('campos obrigatórios vazios retornam erro sem consultar o banco', async () => {
    const getRes = await agent.get('/login')
    const match  = getRes.text.match(/name="_csrf"\s+value="([0-9a-f]{64})"/)
    const token  = match[1]

    const res = await agent
      .post('/login')
      .send({ email: '', senha: '', _csrf: token })

    expect(res.status).toBe(200)
    expect(res.text).toContain('Preencha todos os campos')
    expect(mockPrisma.usuario.findUnique).not.toHaveBeenCalled()
  })
})
