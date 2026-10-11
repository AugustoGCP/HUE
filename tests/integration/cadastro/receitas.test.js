/**
 * Testes de integração — CRUD de Receitas
 *
 * Banco usado: DATABASE_URL_TEST (hue_test).
 */

jest.mock('../../../lib/prisma', () => require('../../harness/prisma').createTestPrisma())

const request = require('supertest')
const prisma  = require('../../../lib/prisma')
const { createTestApp } = require('../../harness/app')

let app
let bancoCriado

const idsParaLimpar = []

beforeAll(async () => {
  app = createTestApp([['/cadastro', require('../../../routes/cadastro')]])
  bancoCriado = await prisma.banco.create({ data: { nome: `Banco Receita Test ${Date.now()}` } })
})

afterEach(async () => {
  if (idsParaLimpar.length === 0) return
  await prisma.receita.deleteMany({ where: { id: { in: idsParaLimpar } } })
  idsParaLimpar.length = 0
})

afterAll(async () => {
  await prisma.banco.delete({ where: { id: bancoCriado.id } })
  await prisma.$disconnect()
})

// ─── POST ─────────────────────────────────────────────────────────────────────

describe('POST /cadastro/api/receitas', () => {
  test('cria receita no banco de dados e retorna 201', async () => {
    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: `Salário ${Date.now()}`, valor: 5000, bancoId: bancoCriado.id, recorrencia: 'MENSAL', diaReceb: 5 })

    expect(res.status).toBe(201)
    expect(res.body.id).toBeDefined()
    idsParaLimpar.push(res.body.id)

    expect(res.body.descricao).toMatch(/Salário/)
    expect(res.body.ativa).toBe(true)

    const salvo = await prisma.receita.findUnique({ where: { id: res.body.id } })
    expect(salvo).not.toBeNull()
    expect(salvo.ativa).toBe(true)
  })

  test('retorna 400 para descrição vazia', async () => {
    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: '   ', valor: 1000, bancoId: bancoCriado.id, recorrencia: 'MENSAL', diaReceb: 5 })

    expect(res.status).toBe(400)
  })

  test('retorna 400 para valor zero', async () => {
    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: 'Salário', valor: 0, bancoId: bancoCriado.id, recorrencia: 'MENSAL', diaReceb: 5 })

    expect(res.status).toBe(400)
  })

  test('retorna 400 para recorrência inválida', async () => {
    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: 'Salário', valor: 1000, bancoId: bancoCriado.id, recorrencia: 'DIARIO', diaReceb: 5 })

    expect(res.status).toBe(400)
  })

  test('retorna 400 para dia fora do intervalo', async () => {
    const res = await request(app)
      .post('/cadastro/api/receitas')
      .send({ descricao: 'Salário', valor: 1000, bancoId: bancoCriado.id, recorrencia: 'MENSAL', diaReceb: 0 })

    expect(res.status).toBe(400)
  })
})

// ─── PUT ──────────────────────────────────────────────────────────────────────

describe('PUT /cadastro/api/receitas/:id', () => {
  test('atualiza receita no banco de dados', async () => {
    const criada = await prisma.receita.create({
      data: { descricao: `Receita Orig ${Date.now()}`, valor: 1000, recorrencia: 'MENSAL', diaReceb: 5, bancoId: bancoCriado.id }
    })
    idsParaLimpar.push(criada.id)

    const res = await request(app)
      .put(`/cadastro/api/receitas/${criada.id}`)
      .send({ descricao: 'Receita Atualizada', valor: 2000, bancoId: bancoCriado.id, recorrencia: 'SEMANAL', diaReceb: 10 })

    expect(res.status).toBe(200)
    expect(res.body.descricao).toBe('Receita Atualizada')
    expect(res.body.diaReceb).toBe(10)

    const atualizada = await prisma.receita.findUnique({ where: { id: criada.id } })
    expect(atualizada.descricao).toBe('Receita Atualizada')
    expect(Number(atualizada.valor)).toBe(2000)
  })

  test('retorna 404 para id inexistente', async () => {
    const res = await request(app)
      .put('/cadastro/api/receitas/999999')
      .send({ descricao: 'Qualquer', valor: 100, bancoId: bancoCriado.id, recorrencia: 'UNICA', diaReceb: 1 })

    expect(res.status).toBe(404)
  })

  test('não atualiza receita desativada', async () => {
    const criada = await prisma.receita.create({
      data: { descricao: `Receita Inativa ${Date.now()}`, valor: 500, recorrencia: 'UNICA', diaReceb: 1, bancoId: bancoCriado.id, ativa: false }
    })
    idsParaLimpar.push(criada.id)

    const res = await request(app)
      .put(`/cadastro/api/receitas/${criada.id}`)
      .send({ descricao: 'Novo Nome', valor: 999, bancoId: bancoCriado.id, recorrencia: 'MENSAL', diaReceb: 5 })

    expect(res.status).toBe(404)
  })
})

// ─── DELETE ───────────────────────────────────────────────────────────────────

describe('DELETE /cadastro/api/receitas/:id', () => {
  test('soft delete: seta ativa: false e mantém o registro', async () => {
    const criada = await prisma.receita.create({
      data: { descricao: `Receita SD ${Date.now()}`, valor: 800, recorrencia: 'MENSAL', diaReceb: 5, bancoId: bancoCriado.id }
    })
    idsParaLimpar.push(criada.id)

    const res = await request(app).delete(`/cadastro/api/receitas/${criada.id}`)

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)

    const receita = await prisma.receita.findUnique({ where: { id: criada.id } })
    expect(receita).not.toBeNull()
    expect(receita.ativa).toBe(false)
  })

  test('receita desativada não aparece em findFirst com ativa: true', async () => {
    const criada = await prisma.receita.create({
      data: { descricao: `Receita Invis ${Date.now()}`, valor: 300, recorrencia: 'UNICA', diaReceb: 1, bancoId: bancoCriado.id }
    })
    idsParaLimpar.push(criada.id)

    await request(app).delete(`/cadastro/api/receitas/${criada.id}`)

    const receita = await prisma.receita.findFirst({ where: { id: criada.id, ativa: true } })
    expect(receita).toBeNull()
  })

  test('retorna 404 para id inexistente', async () => {
    const res = await request(app).delete('/cadastro/api/receitas/999999')
    expect(res.status).toBe(404)
  })

  test('retorna 404 ao deletar receita já desativada', async () => {
    const criada = await prisma.receita.create({
      data: { descricao: `Receita JaDel ${Date.now()}`, valor: 200, recorrencia: 'MENSAL', diaReceb: 5, bancoId: bancoCriado.id, ativa: false }
    })
    idsParaLimpar.push(criada.id)

    const res = await request(app).delete(`/cadastro/api/receitas/${criada.id}`)
    expect(res.status).toBe(404)
  })
})
