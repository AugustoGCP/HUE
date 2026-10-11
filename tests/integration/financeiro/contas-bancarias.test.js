/**
 * Testes de integração — Contas Bancárias
 * Banco usado: DATABASE_URL_TEST (hue_test).
 * Cobre POST /financeiro/api/receitas/:id/lancar
 *      PUT  /financeiro/api/contas-bancarias/:id/conciliar
 *      GET  /financeiro/contas-bancarias (saldo calculado)
 */

jest.mock('../../../lib/prisma', () => require('../../harness/prisma').createTestPrisma())

const request = require('supertest')
const prisma  = require('../../../lib/prisma')
const { createTestApp } = require('../../harness/app')

let app
let banco
let receita

beforeAll(async () => {
  app = createTestApp([['/financeiro', require('../../../routes/financeiro')]])
  banco  = await prisma.banco.create({ data: { nome: `Banco Fin Test ${Date.now()}` } })
  receita = await prisma.receita.create({
    data: {
      descricao:   'Salário Teste',
      valor:       4000,
      recorrencia: 'MENSAL',
      diaReceb:    5,
      bancoId:     banco.id
    }
  })
})

afterAll(async () => {
  await prisma.receitaLancamento.deleteMany({ where: { bancoId: banco.id } })
  await prisma.movimentacao.deleteMany({ where: { bancoId: banco.id } })
  await prisma.receita.deleteMany({ where: { bancoId: banco.id } })
  await prisma.banco.delete({ where: { id: banco.id } })
  await prisma.$disconnect()
})

// ─── GET /financeiro/contas-bancarias ─────────────────────────────────────────

describe('GET /financeiro/contas-bancarias', () => {
  test('200 — renderiza a página com saldo calculado a partir das movimentações', async () => {
    const res = await request(app).get('/financeiro/contas-bancarias')
    expect(res.status).toBe(200)
    expect(res.text).toContain(banco.nome)
  })

  test('saldo inicia em zero para banco sem movimentações', async () => {
    const bancos = await prisma.banco.findMany({
      where:   { id: banco.id },
      include: { movimentacoes: { select: { tipo: true, valor: true } } }
    })
    const saldo = bancos[0].movimentacoes.reduce((acc, m) =>
      m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)
    expect(saldo).toBe(0)
  })
})

// ─── POST /financeiro/api/receitas/:id/lancar ─────────────────────────────────

describe('POST /financeiro/api/receitas/:id/lancar', () => {
  test('201 — cria ReceitaLancamento e Movimentacao CREDITO no banco de dados', async () => {
    const res = await request(app)
      .post(`/financeiro/api/receitas/${receita.id}/lancar`)
      .send({ data: '2026-05-01' })

    expect(res.status).toBe(201)
    expect(res.body.lancamento.receitaId).toBe(receita.id)
    expect(res.body.movimentacao.tipo).toBe('CREDITO')

    // Verifica que a Movimentacao foi gravada no banco
    const mov = await prisma.movimentacao.findFirst({
      where: { bancoId: banco.id, tipo: 'CREDITO', descricao: 'Salário Teste' }
    })
    expect(mov).not.toBeNull()
    expect(Number(mov.valor)).toBe(4000)
  })

  test('201 — aceita valor customizado e o grava corretamente', async () => {
    const res = await request(app)
      .post(`/financeiro/api/receitas/${receita.id}/lancar`)
      .send({ valor: 3500, data: '2026-05-10' })

    expect(res.status).toBe(201)
    expect(res.body.movimentacao.valor).toBe(3500)

    const mov = await prisma.movimentacao.findFirst({
      where: { bancoId: banco.id, valor: { equals: 3500 } }
    })
    expect(mov).not.toBeNull()
  })

  test('saldo acumula corretamente após lançamento', async () => {
    // Após os lançamentos anteriores (4000 + 3500) o banco deve ter créditos
    const movs = await prisma.movimentacao.findMany({ where: { bancoId: banco.id } })
    const saldo = movs.reduce((acc, m) =>
      m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)
    expect(saldo).toBeGreaterThan(0)
  })

  test('400 — data ausente retorna erro', async () => {
    const res = await request(app)
      .post(`/financeiro/api/receitas/${receita.id}/lancar`)
      .send({})
    expect(res.status).toBe(400)
  })

  test('400 — valor zero retorna erro', async () => {
    const res = await request(app)
      .post(`/financeiro/api/receitas/${receita.id}/lancar`)
      .send({ valor: 0, data: '2026-05-01' })
    expect(res.status).toBe(400)
  })

  test('404 — receita inexistente retorna 404', async () => {
    const res = await request(app)
      .post('/financeiro/api/receitas/999999/lancar')
      .send({ data: '2026-05-01' })
    expect(res.status).toBe(404)
  })
})

// ─── PUT /financeiro/api/contas-bancarias/:id/conciliar ───────────────────────

describe('PUT /financeiro/api/contas-bancarias/:id/conciliar', () => {
  test('200 — persiste saldoReal e saldoRealEm no banco de dados', async () => {
    const res = await request(app)
      .put(`/financeiro/api/contas-bancarias/${banco.id}/conciliar`)
      .send({ saldoReal: 9999 })

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.saldoReal).toBe(9999)

    const atualizado = await prisma.banco.findUnique({ where: { id: banco.id } })
    expect(Number(atualizado.saldoReal)).toBe(9999)
    expect(atualizado.saldoRealEm).not.toBeNull()
  })

  test('200 — saldoReal zero é válido', async () => {
    const res = await request(app)
      .put(`/financeiro/api/contas-bancarias/${banco.id}/conciliar`)
      .send({ saldoReal: 0 })
    expect(res.status).toBe(200)
    expect(res.body.saldoReal).toBe(0)
  })

  test('200 — saldoReal negativo é válido', async () => {
    const res = await request(app)
      .put(`/financeiro/api/contas-bancarias/${banco.id}/conciliar`)
      .send({ saldoReal: -500 })
    expect(res.status).toBe(200)
    expect(res.body.saldoReal).toBe(-500)
  })

  test('400 — saldoReal ausente retorna erro', async () => {
    const res = await request(app)
      .put(`/financeiro/api/contas-bancarias/${banco.id}/conciliar`)
      .send({})
    expect(res.status).toBe(400)
  })

  test('404 — banco inexistente retorna 404', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-bancarias/999999/conciliar')
      .send({ saldoReal: 100 })
    expect(res.status).toBe(404)
  })
})

// ─── DELETE /financeiro/api/movimentacoes/:id ─────────────────────────────────

describe('DELETE /financeiro/api/movimentacoes/:id', () => {
  let movimentacaoId

  // Lança uma receita para criar movimentação + receitaLancamento vinculados
  beforeEach(async () => {
    const res = await request(app)
      .post(`/financeiro/api/receitas/${receita.id}/lancar`)
      .send({ data: '2024-01-15' })
    movimentacaoId = res.body.movimentacao.id
  })

  test('200 — soft-deleta movimentação e retorna bancoId/valor/tipo', async () => {
    const res = await request(app).delete(`/financeiro/api/movimentacoes/${movimentacaoId}`)

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)
    expect(res.body.bancoId).toBe(banco.id)
    expect(res.body.valor).toBe(4000)
    expect(res.body.tipo).toBe('CREDITO')
  })

  test('soft-delete marca deletadoEm na Movimentacao e no ReceitaLancamento vinculado', async () => {
    await request(app).delete(`/financeiro/api/movimentacoes/${movimentacaoId}`)

    const mov = await prisma.movimentacao.findUnique({ where: { id: movimentacaoId } })
    expect(mov.deletadoEm).not.toBeNull()

    const lanc = await prisma.receitaLancamento.findFirst({ where: { movimentacaoId } })
    expect(lanc.deletadoEm).not.toBeNull()
  })

  test('saldo do banco diminui o valor da movimentação excluída', async () => {
    const movsBefore = await prisma.movimentacao.findMany({
      where: { bancoId: banco.id, deletadoEm: null }
    })
    const saldoBefore = movsBefore.reduce((acc, m) =>
      m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)

    await request(app).delete(`/financeiro/api/movimentacoes/${movimentacaoId}`)

    const movsAfter = await prisma.movimentacao.findMany({
      where: { bancoId: banco.id, deletadoEm: null }
    })
    const saldoAfter = movsAfter.reduce((acc, m) =>
      m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)

    expect(saldoAfter).toBe(saldoBefore - 4000)
  })

  test('movimentação excluída não aparece no GET /contas-bancarias', async () => {
    await request(app).delete(`/financeiro/api/movimentacoes/${movimentacaoId}`)

    const res = await request(app).get('/financeiro/contas-bancarias')
    expect(res.status).toBe(200)
    // A linha da tabela usa data-mov-id; se deletada, não deve aparecer no HTML
    expect(res.text).not.toContain(`data-mov-id="${movimentacaoId}"`)
  })

  test('404 — movimentação inexistente', async () => {
    const res = await request(app).delete('/financeiro/api/movimentacoes/999999')
    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('404 — segunda exclusão da mesma movimentação', async () => {
    await request(app).delete(`/financeiro/api/movimentacoes/${movimentacaoId}`)
    const res = await request(app).delete(`/financeiro/api/movimentacoes/${movimentacaoId}`)
    expect(res.status).toBe(404)
  })

  test('400 — id não numérico', async () => {
    const res = await request(app).delete('/financeiro/api/movimentacoes/xyz')
    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })
})

// ─── Ordenação de movimentações ───────────────────────────────────────────────

describe('ordenação — movimentações retornam da mais recente para a mais antiga', () => {
  const FinanceiroService = require('../../../services/financeiro.service')
  let ids = []

  beforeAll(async () => {
    // Cria 3 movimentações com datas distintas (passado → presente)
    const datas = ['2025-01-04', '2025-01-05', '2025-01-10']
    for (const d of datas) {
      const m = await prisma.movimentacao.create({
        data: { bancoId: banco.id, tipo: 'CREDITO', valor: 1, descricao: `Ord ${d}`, data: new Date(d) }
      })
      ids.push(m.id)
    }
  })

  afterAll(async () => {
    await prisma.movimentacao.deleteMany({ where: { id: { in: ids } } })
  })

  test('movimentacoes vêm em ordem decrescente de data', async () => {
    const { movimentacoes } = await FinanceiroService.listarContasBancarias()
    const doTeste = movimentacoes.filter(m => ids.includes(m.id))
    expect(doTeste).toHaveLength(3)
    // dia 10 → dia 5 → dia 4
    expect(new Date(doTeste[0].data) >= new Date(doTeste[1].data)).toBe(true)
    expect(new Date(doTeste[1].data) >= new Date(doTeste[2].data)).toBe(true)
  })

  test('movimentação do dia 10 aparece antes do dia 5', async () => {
    const { movimentacoes } = await FinanceiroService.listarContasBancarias()
    const doTeste = movimentacoes.filter(m => ids.includes(m.id))
    const idx10 = doTeste.findIndex(m => m.descricao === 'Ord 2025-01-10')
    const idx5  = doTeste.findIndex(m => m.descricao === 'Ord 2025-01-05')
    expect(idx10).toBeLessThan(idx5)
  })

  test('movimentação do dia 5 aparece antes do dia 4', async () => {
    const { movimentacoes } = await FinanceiroService.listarContasBancarias()
    const doTeste = movimentacoes.filter(m => ids.includes(m.id))
    const idx5 = doTeste.findIndex(m => m.descricao === 'Ord 2025-01-05')
    const idx4 = doTeste.findIndex(m => m.descricao === 'Ord 2025-01-04')
    expect(idx5).toBeLessThan(idx4)
  })
})
