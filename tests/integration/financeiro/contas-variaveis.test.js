/**
 * Testes de integração — Contas Variáveis
 * Banco usado: DATABASE_URL_TEST (hue_test).
 * Cobre POST   /financeiro/api/contas-variaveis
 *      PUT    /financeiro/api/contas-variaveis/:id
 *      DELETE /financeiro/api/contas-variaveis/:id
 *      PATCH  /financeiro/api/contas-variaveis/:id/baixa
 *      GET    /financeiro/contas-variaveis
 *
 * Regras de negócio:
 *  - Criar NÃO debita o banco (apenas registra, status PENDENTE)
 *  - Dar baixa verifica saldo >= valor, cria DEBITO e muda para PAGO
 *  - Excluir faz soft-delete das movimentações vinculadas
 */

jest.mock('../../../lib/prisma', () => require('../../harness/prisma').createTestPrisma())

const request = require('supertest')
const prisma  = require('../../../lib/prisma')
const { createTestApp } = require('../../harness/app')
const { saldoBanco }    = require('../../harness/saldo')

let app, banco, categoria

beforeAll(async () => {
  app = createTestApp([['/financeiro', require('../../../routes/financeiro')]])
  banco     = await prisma.banco.create({ data: { nome: `Banco CV Test ${Date.now()}` } })
  categoria = await prisma.categoria.create({ data: { nome: `Cat CV Test ${Date.now()}` } })

  // Saldo inicial: R$ 50.000
  await prisma.movimentacao.create({
    data: { bancoId: banco.id, tipo: 'CREDITO', valor: 50000, descricao: 'Saldo inicial teste', data: new Date() }
  })
})

afterAll(async () => {
  await prisma.contaVariavel.deleteMany({ where: { bancoId: banco.id } })
  await prisma.movimentacao.deleteMany({ where: { bancoId: banco.id } })
  await prisma.categoria.delete({ where: { id: categoria.id } })
  await prisma.banco.delete({ where: { id: banco.id } })
  await prisma.$disconnect()
})

// ─── GET /financeiro/contas-variaveis ─────────────────────────────────────────

describe('GET /financeiro/contas-variaveis', () => {
  test('200 — renderiza a página', async () => {
    const res = await request(app).get('/financeiro/contas-variaveis')
    expect(res.status).toBe(200)
    expect(res.text).toContain('Contas Variáveis')
  })
})

// ─── POST /financeiro/api/contas-variaveis ────────────────────────────────────

describe('POST /financeiro/api/contas-variaveis', () => {
  test('201 — cria e persiste no banco com status PENDENTE', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ descricao: 'Almoço Integ', valor: 45, data: '2026-05-01', bancoId: banco.id, categoriaId: categoria.id })

    expect(res.status).toBe(201)
    expect(res.body.status).toBe('PENDENTE')
    expect(res.body.banco.id).toBe(banco.id)

    const cv = await prisma.contaVariavel.findFirst({ where: { descricao: 'Almoço Integ', bancoId: banco.id } })
    expect(cv).not.toBeNull()
    expect(cv.status).toBe('PENDENTE')
  })

  test('NÃO cria movimentacao ao criar (saldo não altera)', async () => {
    const saldoAntes = await saldoBanco(banco.id)

    await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ descricao: 'Sem Debito Criacao', valor: 100, data: '2026-05-01', bancoId: banco.id })

    const saldoDepois = await saldoBanco(banco.id)
    expect(saldoDepois).toBe(saldoAntes)
  })

  test('400 — descrição ausente', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ valor: 45, data: '2026-05-01', bancoId: banco.id })

    expect(res.status).toBe(400)
  })

  test('400 — valor negativo', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-variaveis')
      .send({ descricao: 'X', valor: -10, data: '2026-05-01', bancoId: banco.id })

    expect(res.status).toBe(400)
  })
})

// ─── PUT /financeiro/api/contas-variaveis/:id ─────────────────────────────────

describe('PUT /financeiro/api/contas-variaveis/:id', () => {
  let cvId

  beforeAll(async () => {
    const cv = await prisma.contaVariavel.create({
      data: { descricao: 'Antes Edição CV', valor: 80, data: new Date('2026-05-01'), origem: 'MANUAL', bancoId: banco.id }
    })
    cvId = cv.id
  })

  test('200 — atualiza e persiste no banco', async () => {
    const res = await request(app)
      .put(`/financeiro/api/contas-variaveis/${cvId}`)
      .send({ descricao: 'Depois Edição CV', valor: 90, data: '2026-05-03', bancoId: banco.id })

    expect(res.status).toBe(200)
    expect(res.body.descricao).toBe('Depois Edição CV')
    expect(Number(res.body.valor)).toBe(90)

    const cv = await prisma.contaVariavel.findUnique({ where: { id: cvId } })
    expect(cv.descricao).toBe('Depois Edição CV')
  })

  test('404 — id inexistente', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-variaveis/999999')
      .send({ descricao: 'X', valor: 10, data: '2026-05-01', bancoId: banco.id })

    expect(res.status).toBe(404)
  })
})

// ─── PATCH /financeiro/api/contas-variaveis/:id/baixa ─────────────────────────

describe('PATCH /financeiro/api/contas-variaveis/:id/baixa', () => {
  test('200 — dá baixa, cria DEBITO e muda status para PAGO', async () => {
    const cv = await prisma.contaVariavel.create({
      data: { descricao: 'Dar Baixa Integ', valor: 120, data: new Date('2026-05-01'), origem: 'MANUAL', bancoId: banco.id }
    })

    const saldoAntes = await saldoBanco(banco.id)

    const res = await request(app).patch(`/financeiro/api/contas-variaveis/${cv.id}/baixa`)

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('PAGO')

    // Verificar movimentação DEBITO criada
    const mov = await prisma.movimentacao.findFirst({
      where: { contaVariavelId: cv.id, tipo: 'DEBITO', deletadoEm: null }
    })
    expect(mov).not.toBeNull()
    expect(Number(mov.valor)).toBe(120)

    // Verificar saldo reduzido
    const saldoDepois = await saldoBanco(banco.id)
    expect(saldoDepois).toBe(saldoAntes - 120)
  })

  test('400 — já está paga', async () => {
    const cv = await prisma.contaVariavel.create({
      data: { descricao: 'Já Paga', valor: 50, data: new Date('2026-05-01'), origem: 'MANUAL', status: 'PAGO', bancoId: banco.id }
    })

    const res = await request(app).patch(`/financeiro/api/contas-variaveis/${cv.id}/baixa`)

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/já está paga/i)
  })

  test('400 — saldo insuficiente no banco', async () => {
    const bancoSemSaldo = await prisma.banco.create({ data: { nome: `Banco Sem Saldo CV ${Date.now()}` } })

    const cv = await prisma.contaVariavel.create({
      data: { descricao: 'Sem Saldo', valor: 999, data: new Date('2026-05-01'), origem: 'MANUAL', bancoId: bancoSemSaldo.id }
    })

    try {
      const res = await request(app).patch(`/financeiro/api/contas-variaveis/${cv.id}/baixa`)
      expect(res.status).toBe(400)
      expect(res.body.erro).toMatch(/saldo insuficiente/i)
    } finally {
      await prisma.contaVariavel.delete({ where: { id: cv.id } })
      await prisma.banco.delete({ where: { id: bancoSemSaldo.id } })
    }
  })

  test('404 — id inexistente', async () => {
    const res = await request(app).patch('/financeiro/api/contas-variaveis/999999/baixa')
    expect(res.status).toBe(404)
  })
})

// ─── DELETE /financeiro/api/contas-variaveis/:id ──────────────────────────────

describe('DELETE /financeiro/api/contas-variaveis/:id', () => {
  test('200 — remove conta variável', async () => {
    const cv = await prisma.contaVariavel.create({
      data: { descricao: 'Para Excluir CV', valor: 30, data: new Date('2026-05-01'), origem: 'MANUAL', bancoId: banco.id }
    })

    const res = await request(app).delete(`/financeiro/api/contas-variaveis/${cv.id}`)

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)

    const deleted = await prisma.contaVariavel.findUnique({ where: { id: cv.id } })
    expect(deleted).toBeNull()
  })

  test('excluir paga reverte débito (soft-delete da movimentação)', async () => {
    const cv = await prisma.contaVariavel.create({
      data: { descricao: 'Excluir e Reverter CV', valor: 200, data: new Date('2026-05-01'), origem: 'MANUAL', bancoId: banco.id }
    })

    // Dar baixa primeiro
    await request(app).patch(`/financeiro/api/contas-variaveis/${cv.id}/baixa`)
    const saldoAposBaixa = await saldoBanco(banco.id)

    // Excluir
    await request(app).delete(`/financeiro/api/contas-variaveis/${cv.id}`)
    const saldoAposDelete = await saldoBanco(banco.id)

    // Saldo deve ter voltado ao que era antes da baixa
    expect(saldoAposDelete).toBe(saldoAposBaixa + 200)
  })

  test('404 — id inexistente', async () => {
    const res = await request(app).delete('/financeiro/api/contas-variaveis/999999')
    expect(res.status).toBe(404)
  })

  test('400 — id não numérico', async () => {
    const res = await request(app).delete('/financeiro/api/contas-variaveis/xyz')
    expect(res.status).toBe(400)
  })
})

// ─── Ordenação ────────────────────────────────────────────────────────────────

describe('ordenação — contas variáveis retornam da mais recente para a mais antiga', () => {
  const ContasVariaveisService = require('../../../services/contas-variaveis.service')
  let ids = []

  beforeAll(async () => {
    const datas = ['2025-03-04', '2025-03-05', '2025-03-10']
    for (const d of datas) {
      const cv = await prisma.contaVariavel.create({
        data: { descricao: `Ord ${d}`, valor: 1, data: new Date(d), origem: 'MANUAL', bancoId: banco.id }
      })
      ids.push(cv.id)
    }
  })

  afterAll(async () => {
    await prisma.contaVariavel.deleteMany({ where: { id: { in: ids } } })
  })

  test('contas vêm em ordem decrescente de data', async () => {
    const lista = await ContasVariaveisService.listar()
    const doTeste = lista.filter(cv => ids.includes(cv.id))
    expect(doTeste).toHaveLength(3)
    expect(new Date(doTeste[0].data) >= new Date(doTeste[1].data)).toBe(true)
    expect(new Date(doTeste[1].data) >= new Date(doTeste[2].data)).toBe(true)
  })

  test('conta do dia 10 aparece antes do dia 5', async () => {
    const lista = await ContasVariaveisService.listar()
    const doTeste = lista.filter(cv => ids.includes(cv.id))
    const idx10 = doTeste.findIndex(cv => cv.descricao === 'Ord 2025-03-10')
    const idx5  = doTeste.findIndex(cv => cv.descricao === 'Ord 2025-03-05')
    expect(idx10).toBeLessThan(idx5)
  })

  test('conta do dia 5 aparece antes do dia 4', async () => {
    const lista = await ContasVariaveisService.listar()
    const doTeste = lista.filter(cv => ids.includes(cv.id))
    const idx5 = doTeste.findIndex(cv => cv.descricao === 'Ord 2025-03-05')
    const idx4 = doTeste.findIndex(cv => cv.descricao === 'Ord 2025-03-04')
    expect(idx5).toBeLessThan(idx4)
  })
})
