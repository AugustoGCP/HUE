/**
 * Testes de integração — CRUD de Bancos
 *
 * Banco usado: DATABASE_URL_TEST (hue_test).
 * O mock factory usa DATABASE_URL_TEST diretamente — nunca DATABASE_URL —
 * para garantir isolamento mesmo que a variável seja sobrescrita por engano.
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
  await prisma.banco.deleteMany({ where: { nome: { in: nomesTestados } } })
  nomesTestados.length = 0
})

afterAll(() => prisma.$disconnect())

// ─── POST ─────────────────────────────────────────────────────────────────────

describe('POST /cadastro/api/bancos', () => {
  test('cria banco no banco de dados e retorna 201', async () => {
    const nome = `Banco Teste ${Date.now()}`
    nomesTestados.push(nome)

    const res = await request(app)
      .post('/cadastro/api/bancos')
      .send({ nome })

    expect(res.status).toBe(201)
    expect(res.body.id).toBeDefined()
    expect(res.body.nome).toBe(nome)

    const salvo = await prisma.banco.findUnique({ where: { id: res.body.id } })
    expect(salvo).not.toBeNull()
    expect(salvo.nome).toBe(nome)
    expect(salvo.deletadoEm).toBeNull()
  })

  test('retorna 409 ao criar banco com nome duplicado', async () => {
    const nome = `Banco Dup ${Date.now()}`
    nomesTestados.push(nome)

    await request(app).post('/cadastro/api/bancos').send({ nome })
    const res = await request(app).post('/cadastro/api/bancos').send({ nome })

    expect(res.status).toBe(409)
  })

  test('retorna 400 para nome vazio', async () => {
    const res = await request(app).post('/cadastro/api/bancos').send({ nome: '   ' })
    expect(res.status).toBe(400)
  })
})

// ─── PUT ──────────────────────────────────────────────────────────────────────

describe('PUT /cadastro/api/bancos/:id', () => {
  test('atualiza nome no banco de dados', async () => {
    const nomeOriginal   = `Banco Orig ${Date.now()}`
    const nomeAtualizado = `Banco Atual ${Date.now()}`
    nomesTestados.push(nomeOriginal, nomeAtualizado)

    const criado = await prisma.banco.create({ data: { nome: nomeOriginal } })

    const res = await request(app)
      .put(`/cadastro/api/bancos/${criado.id}`)
      .send({ nome: nomeAtualizado })

    expect(res.status).toBe(200)
    expect(res.body.nome).toBe(nomeAtualizado)

    const atualizado = await prisma.banco.findUnique({ where: { id: criado.id } })
    expect(atualizado.nome).toBe(nomeAtualizado)
  })

  test('retorna 404 para id inexistente', async () => {
    const res = await request(app)
      .put('/cadastro/api/bancos/999999')
      .send({ nome: 'Qualquer' })
    expect(res.status).toBe(404)
  })

  test('não atualiza banco soft-deleted', async () => {
    const nome = `Banco Del ${Date.now()}`
    nomesTestados.push(nome)

    const criado = await prisma.banco.create({ data: { nome, deletadoEm: new Date() } })

    const res = await request(app)
      .put(`/cadastro/api/bancos/${criado.id}`)
      .send({ nome: 'Novo Nome' })

    expect(res.status).toBe(404)
  })
})

// ─── DELETE ───────────────────────────────────────────────────────────────────

describe('DELETE /cadastro/api/bancos/:id', () => {
  test('soft delete: seta deletadoEm e mantém o registro', async () => {
    const nome = `Banco SD ${Date.now()}`
    nomesTestados.push(nome)

    const criado = await prisma.banco.create({ data: { nome } })

    const res = await request(app).delete(`/cadastro/api/bancos/${criado.id}`)

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)

    const banco = await prisma.banco.findUnique({ where: { id: criado.id } })
    expect(banco).not.toBeNull()
    expect(banco.deletadoEm).not.toBeNull()
    expect(banco.deletadoEm).toBeInstanceOf(Date)
  })

  test('banco deletado não aparece em findFirst com deletadoEm: null', async () => {
    const nome = `Banco Inativo ${Date.now()}`
    nomesTestados.push(nome)

    const criado = await prisma.banco.create({ data: { nome } })
    await request(app).delete(`/cadastro/api/bancos/${criado.id}`)

    const banco = await prisma.banco.findFirst({
      where: { id: criado.id, deletadoEm: null },
    })
    expect(banco).toBeNull()
  })

  test('retorna 404 para id inexistente', async () => {
    const res = await request(app).delete('/cadastro/api/bancos/999999')
    expect(res.status).toBe(404)
  })

  test('retorna 404 ao deletar banco já soft-deleted', async () => {
    const nome = `Banco JaDel ${Date.now()}`
    nomesTestados.push(nome)

    const criado = await prisma.banco.create({ data: { nome, deletadoEm: new Date() } })

    const res = await request(app).delete(`/cadastro/api/bancos/${criado.id}`)
    expect(res.status).toBe(404)
  })
})
