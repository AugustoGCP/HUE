/**
 * Testes de integração — CRUD de Categorias
 * Banco usado: DATABASE_URL_TEST (hue_test).
 */

jest.mock('../../../lib/prisma', () => require('../../harness/prisma').createTestPrisma())

const request = require('supertest')
const prisma  = require('../../../lib/prisma')
const { createTestApp } = require('../../harness/app')

let app
const nomesTestados = []

beforeAll(() => { app = createTestApp([['/cadastro', require('../../../routes/cadastro')]]) })

afterEach(async () => {
  if (nomesTestados.length === 0) return
  await prisma.categoria.deleteMany({ where: { nome: { in: nomesTestados } } })
  nomesTestados.length = 0
})

afterAll(() => prisma.$disconnect())

// ─── POST /cadastro/api/categorias ───────────────────────────────────────────

describe('POST /cadastro/api/categorias', () => {
  test('cria categoria no banco de dados e retorna 201', async () => {
    const nome = `Cat Teste ${Date.now()}`
    nomesTestados.push(nome)

    const res = await request(app)
      .post('/cadastro/api/categorias')
      .send({ nome })

    expect(res.status).toBe(201)
    expect(res.body.id).toBeDefined()
    expect(res.body.nome).toBe(nome)

    const salvo = await prisma.categoria.findUnique({ where: { id: res.body.id } })
    expect(salvo).not.toBeNull()
    expect(salvo.nome).toBe(nome)
  })

  test('retorna 409 ao criar categoria com nome duplicado', async () => {
    const nome = `Cat Dup ${Date.now()}`
    nomesTestados.push(nome)

    await request(app).post('/cadastro/api/categorias').send({ nome })
    const res = await request(app).post('/cadastro/api/categorias').send({ nome })

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/já existe/i)
  })

  test('retorna 400 para nome vazio', async () => {
    const res = await request(app).post('/cadastro/api/categorias').send({ nome: '   ' })
    expect(res.status).toBe(400)
  })
})

// ─── PUT /cadastro/api/categorias/:id ────────────────────────────────────────

describe('PUT /cadastro/api/categorias/:id', () => {
  test('atualiza nome no banco de dados', async () => {
    const nomeOriginal   = `Cat Orig ${Date.now()}`
    const nomeAtualizado = `Cat Atual ${Date.now()}`
    nomesTestados.push(nomeOriginal, nomeAtualizado)

    const criada = await prisma.categoria.create({ data: { nome: nomeOriginal } })

    const res = await request(app)
      .put(`/cadastro/api/categorias/${criada.id}`)
      .send({ nome: nomeAtualizado })

    expect(res.status).toBe(200)
    expect(res.body.nome).toBe(nomeAtualizado)

    const atualizada = await prisma.categoria.findUnique({ where: { id: criada.id } })
    expect(atualizada.nome).toBe(nomeAtualizado)
  })

  test('retorna 404 para id inexistente', async () => {
    const res = await request(app)
      .put('/cadastro/api/categorias/999999')
      .send({ nome: 'Qualquer' })
    expect(res.status).toBe(404)
  })

  test('retorna 409 ao renomear para um nome já existente', async () => {
    const nomeA = `Cat A ${Date.now()}`
    const nomeB = `Cat B ${Date.now()}`
    nomesTestados.push(nomeA, nomeB)

    await prisma.categoria.create({ data: { nome: nomeA } })
    const criada = await prisma.categoria.create({ data: { nome: nomeB } })

    const res = await request(app)
      .put(`/cadastro/api/categorias/${criada.id}`)
      .send({ nome: nomeA })

    expect(res.status).toBe(409)
    expect(res.body.erro).toMatch(/já existe/i)
  })

  test('retorna 400 para id não numérico', async () => {
    const res = await request(app)
      .put('/cadastro/api/categorias/abc')
      .send({ nome: 'Qualquer' })
    expect(res.status).toBe(400)
  })
})

// ─── DELETE /cadastro/api/categorias/:id ─────────────────────────────────────

describe('DELETE /cadastro/api/categorias/:id', () => {
  test('remove categoria do banco de dados', async () => {
    const nome = `Cat Del ${Date.now()}`
    const criada = await prisma.categoria.create({ data: { nome } })

    const res = await request(app).delete(`/cadastro/api/categorias/${criada.id}`)

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)

    const removida = await prisma.categoria.findUnique({ where: { id: criada.id } })
    expect(removida).toBeNull()
  })

  test('retorna 404 para id inexistente', async () => {
    const res = await request(app).delete('/cadastro/api/categorias/999999')
    expect(res.status).toBe(404)
  })

  test('retorna 400 para id não numérico', async () => {
    const res = await request(app).delete('/cadastro/api/categorias/abc')
    expect(res.status).toBe(400)
  })

  test('retorna 404 ao excluir categoria já removida', async () => {
    const nome = `Cat JaDel ${Date.now()}`
    const criada = await prisma.categoria.create({ data: { nome } })
    await request(app).delete(`/cadastro/api/categorias/${criada.id}`)

    const res = await request(app).delete(`/cadastro/api/categorias/${criada.id}`)
    expect(res.status).toBe(404)
  })
})
