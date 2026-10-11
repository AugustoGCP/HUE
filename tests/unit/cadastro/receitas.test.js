/**
 * Testes unitários — CRUD de Receitas
 * Prisma é completamente mockado; nenhuma conexão com banco.
 */

const mockPrisma = {
  banco: {
    findMany: jest.fn(),
  },
  receita: {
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

const TEST_CSRF_SECRET = 'hue-unit-receitas-csrf-secret-fixo-12345678901234567890123456789012'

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

// ─── POST /cadastro/api/receitas ──────────────────────────────────────────────

describe('POST /cadastro/api/receitas', () => {
  const receitaBase = {
    id: 1, descricao: 'Salário', valor: 5000, recorrencia: 'MENSAL',
    diaReceb: 5, bancoId: 1, ativa: true, criadoEm: new Date(),
    banco: { nome: 'Nubank' }
  }

  test('201 — cria receita e retorna o objeto criado', async () => {
    mockPrisma.receita.create.mockResolvedValue(receitaBase)

    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: 'Salário', valor: 5000, bancoId: 1, recorrencia: 'MENSAL', diaReceb: 5 })

    expect(res.status).toBe(201)
    expect(res.body.descricao).toBe('Salário')
    expect(mockPrisma.receita.create).toHaveBeenCalledWith({
      data:    { descricao: 'Salário', valor: 5000, bancoId: 1, recorrencia: 'MENSAL', diaReceb: 5 },
      include: { banco: { select: { nome: true } } }
    })
  })

  test('400 — descrição vazia retorna erro', async () => {
    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: '   ', valor: 1000, bancoId: 1, recorrencia: 'MENSAL', diaReceb: 5 })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/descri/i)
    expect(mockPrisma.receita.create).not.toHaveBeenCalled()
  })

  test('400 — valor zero retorna erro', async () => {
    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: 'Salário', valor: 0, bancoId: 1, recorrencia: 'MENSAL', diaReceb: 5 })

    expect(res.status).toBe(400)
    expect(mockPrisma.receita.create).not.toHaveBeenCalled()
  })

  test('400 — recorrência inválida retorna erro', async () => {
    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: 'Salário', valor: 1000, bancoId: 1, recorrencia: 'DIARIO', diaReceb: 5 })

    expect(res.status).toBe(400)
    expect(mockPrisma.receita.create).not.toHaveBeenCalled()
  })

  test('400 — dia fora do intervalo 1-31 retorna erro', async () => {
    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: 'Salário', valor: 1000, bancoId: 1, recorrencia: 'MENSAL', diaReceb: 32 })

    expect(res.status).toBe(400)
    expect(mockPrisma.receita.create).not.toHaveBeenCalled()
  })

  test('400 — bancoId ausente retorna erro', async () => {
    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: 'Salário', valor: 1000, recorrencia: 'MENSAL', diaReceb: 5 })

    expect(res.status).toBe(400)
    expect(mockPrisma.receita.create).not.toHaveBeenCalled()
  })
})

// ─── PUT /cadastro/api/receitas/:id ───────────────────────────────────────────

describe('PUT /cadastro/api/receitas/:id', () => {
  const receitaAtualizada = {
    id: 1, descricao: 'Salário Novo', valor: 6000, recorrencia: 'MENSAL',
    diaReceb: 10, bancoId: 2, ativa: true, criadoEm: new Date(),
    banco: { nome: 'Itaú' }
  }

  test('200 — atualiza receita e retorna objeto atualizado', async () => {
    mockPrisma.receita.update.mockResolvedValue(receitaAtualizada)

    const res = await request(app)
      .put('/cadastro/api/receitas/1')
      .send({ descricao: 'Salário Novo', valor: 6000, bancoId: 2, recorrencia: 'MENSAL', diaReceb: 10 })

    expect(res.status).toBe(200)
    expect(res.body.descricao).toBe('Salário Novo')
    expect(mockPrisma.receita.update).toHaveBeenCalledWith({
      where:   { id: 1, ativa: true },
      data:    { descricao: 'Salário Novo', valor: 6000, bancoId: 2, recorrencia: 'MENSAL', diaReceb: 10 },
      include: { banco: { select: { nome: true } } }
    })
  })

  test('400 — descrição vazia retorna erro', async () => {
    const res = await request(app)
      .put('/cadastro/api/receitas/1')
      .send({ descricao: '', valor: 1000, bancoId: 1, recorrencia: 'MENSAL', diaReceb: 5 })

    expect(res.status).toBe(400)
    expect(mockPrisma.receita.update).not.toHaveBeenCalled()
  })

  test('404 — receita não encontrada (P2025)', async () => {
    const err = Object.assign(new Error(), { code: 'P2025' })
    mockPrisma.receita.update.mockRejectedValue(err)

    const res = await request(app)
      .put('/cadastro/api/receitas/999')
      .send({ descricao: 'Qualquer', valor: 100, bancoId: 1, recorrencia: 'UNICA', diaReceb: 1 })

    expect(res.status).toBe(404)
  })
})

// ─── DELETE /cadastro/api/receitas/:id ────────────────────────────────────────

describe('DELETE /cadastro/api/receitas/:id', () => {
  test('200 — soft delete: chama update com ativa: false', async () => {
    mockPrisma.receita.update.mockResolvedValue({ id: 1, ativa: false })

    const res = await request(app).delete('/cadastro/api/receitas/1')

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(mockPrisma.receita.update).toHaveBeenCalledWith({
      where: { id: 1, ativa: true },
      data:  { ativa: false }
    })
  })

  test('404 — receita não encontrada (P2025)', async () => {
    const err = Object.assign(new Error(), { code: 'P2025' })
    mockPrisma.receita.update.mockRejectedValue(err)

    const res = await request(app).delete('/cadastro/api/receitas/999')

    expect(res.status).toBe(404)
  })

  test('soft delete não apaga registro — apenas seta ativa: false', async () => {
    mockPrisma.receita.update.mockResolvedValue({ id: 1, ativa: false })

    await request(app).delete('/cadastro/api/receitas/1')

    expect(mockPrisma.receita.delete).toBeUndefined()
    expect(mockPrisma.receita.update).toHaveBeenCalledTimes(1)
  })
})
