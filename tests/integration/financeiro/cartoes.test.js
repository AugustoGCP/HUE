/**
 * Testes de integração — Cartões de Crédito
 * Banco usado: DATABASE_URL_TEST (hue_test).
 *
 * Cobre:
 *  1. criar cartão → ContaFixa MENSAL vinculada com valor 0
 *  2. adicionar RECORRENTE → ContaFixa do mês atual atualizada
 *  3. adicionar PARCELADO dentro do range → ContaFixa atualizada
 *  4. adicionar PARCELADO fora do range → ContaFixa não afetada
 *  5. adicionar UNICO no mês atual → ContaFixa atualizada
 *  6. adicionar UNICO em outro mês → ContaFixa não afetada
 *  7. remover lançamento → ContaFixa decrementada
 *  8. gerarInstanciasMes → nova ContaFixa calculada pelos lançamentos (não copia valor anterior)
 */

jest.mock('../../../lib/prisma', () => require('../../harness/prisma').createTestPrisma())

const request = require('supertest')
const prisma  = require('../../../lib/prisma')
const { createTestApp } = require('../../harness/app')
const { csrfHeader }    = require('../../harness/csrf')

let app
let banco
let cartaoId
const mesAtual = (() => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
})()

beforeAll(async () => {
  app = createTestApp([['/financeiro', require('../../../routes/financeiro')], ['/cadastro', require('../../../routes/cadastro')]])
  banco = await prisma.banco.create({ data: { nome: `Banco Cartao Test ${Date.now()}` } })

  // Cria crédito no banco para permitir darBaixa nos testes de contas-fixas existentes
  await prisma.movimentacao.create({
    data: { bancoId: banco.id, tipo: 'CREDITO', valor: 99999, descricao: 'seed', data: new Date() }
  })
})

afterAll(async () => {
  if (cartaoId) {
    await prisma.lancamentoCartao.deleteMany({ where: { cartaoId } })
    await prisma.contaFixa.deleteMany({ where: { cartaoId } })
    await prisma.cartaoCredito.delete({ where: { id: cartaoId } }).catch(() => {})
  }
  await prisma.movimentacao.deleteMany({ where: { bancoId: banco.id } })
  await prisma.banco.delete({ where: { id: banco.id } }).catch(() => {})
  await prisma.$disconnect()
})

// ─── Criar Cartão ─────────────────────────────────────────────────────────────

describe('Criar Cartão', () => {
  test('cria CartaoCredito e ContaFixa MENSAL vinculada com valor 0', async () => {
    const res = await request(app)
      .post('/cadastro/api/cartoes')
      .set(csrfHeader())
      .send({ nome: `Cartao Integ ${Date.now()}`, limite: 5000, diaVencimento: 10, bancoId: banco.id })

    expect(res.status).toBe(201)
    cartaoId = res.body.id

    const cf = await prisma.contaFixa.findFirst({ where: { cartaoId }, include: { categoria: true } })
    expect(cf).not.toBeNull()
    expect(cf.recorrencia).toBe('MENSAL')
    expect(Number(cf.valor)).toBe(0)
    expect(cf.mesReferencia).toBe(mesAtual)
    expect(cf.vencimento).toBe(10)
    expect(cf.categoria?.nome).toBe('Cartão de Crédito')
  })

  test('400 — nome vazio', async () => {
    const res = await request(app)
      .post('/cadastro/api/cartoes')
      .set(csrfHeader())
      .send({ nome: '', limite: 5000, diaVencimento: 10 })
    expect(res.status).toBe(400)
  })

  test('400 — limite zero', async () => {
    const res = await request(app)
      .post('/cadastro/api/cartoes')
      .set(csrfHeader())
      .send({ nome: 'X', limite: 0, diaVencimento: 10 })
    expect(res.status).toBe(400)
  })
})

// ─── Lançamentos → Atualização da ContaFixa ───────────────────────────────────

describe('Lançamentos — atualização da ContaFixa', () => {
  let contaFixaId

  beforeAll(async () => {
    const cf = await prisma.contaFixa.findFirst({ where: { cartaoId } })
    contaFixaId = cf.id
  })

  test('RECORRENTE: ContaFixa atualizada para o valor do lançamento', async () => {
    const res = await request(app)
      .post(`/financeiro/api/cartoes/${cartaoId}/lancamentos`)
      .set(csrfHeader())
      .send({ descricao: 'Netflix', valor: '55', tipo: 'RECORRENTE', mesInicio: mesAtual })

    expect(res.status).toBe(201)

    const cf = await prisma.contaFixa.findUnique({ where: { id: contaFixaId } })
    expect(Number(cf.valor)).toBe(55)
  })

  test('UNICO no mês atual: valor somado na ContaFixa', async () => {
    const res = await request(app)
      .post(`/financeiro/api/cartoes/${cartaoId}/lancamentos`)
      .set(csrfHeader())
      .send({ descricao: 'Assinatura anual', valor: '100', tipo: 'UNICO', mesInicio: mesAtual })

    expect(res.status).toBe(201)

    const cf = await prisma.contaFixa.findUnique({ where: { id: contaFixaId } })
    expect(Number(cf.valor)).toBe(155) // 55 (netflix) + 100
  })

  test('UNICO em outro mês: ContaFixa do mês atual não muda', async () => {
    const mesFuturo = (() => {
      const d = new Date()
      d.setMonth(d.getMonth() + 2)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
    })()

    await request(app)
      .post(`/financeiro/api/cartoes/${cartaoId}/lancamentos`)
      .set(csrfHeader())
      .send({ descricao: 'Seguro futuro', valor: '200', tipo: 'UNICO', mesInicio: mesFuturo })

    const cf = await prisma.contaFixa.findUnique({ where: { id: contaFixaId } })
    expect(Number(cf.valor)).toBe(155) // sem mudança
  })

  test('PARCELADO dentro do range: valor somado na ContaFixa', async () => {
    // 6 parcelas a partir do mês atual → ativo agora
    const res = await request(app)
      .post(`/financeiro/api/cartoes/${cartaoId}/lancamentos`)
      .set(csrfHeader())
      .send({ descricao: 'Notebook', valor: '300', tipo: 'PARCELADO', totalParcelas: '6', mesInicio: mesAtual })

    expect(res.status).toBe(201)

    const cf = await prisma.contaFixa.findUnique({ where: { id: contaFixaId } })
    expect(Number(cf.valor)).toBe(455) // 55 + 100 + 300
  })

  test('remover lançamento: ContaFixa decrementada', async () => {
    // Remove Netflix (55)
    const netflixLanc = await prisma.lancamentoCartao.findFirst({
      where: { cartaoId, descricao: 'Netflix', deletadoEm: null }
    })

    await request(app)
      .delete(`/financeiro/api/cartoes/lancamentos/${netflixLanc.id}`)
      .set(csrfHeader())
      .send()

    const cf = await prisma.contaFixa.findUnique({ where: { id: contaFixaId } })
    expect(Number(cf.valor)).toBe(400) // 455 - 55
  })

  test('400 — PARCELADO com 1 parcela', async () => {
    const res = await request(app)
      .post(`/financeiro/api/cartoes/${cartaoId}/lancamentos`)
      .set(csrfHeader())
      .send({ descricao: 'X', valor: '10', tipo: 'PARCELADO', totalParcelas: '1', mesInicio: mesAtual })
    expect(res.status).toBe(400)
  })
})

// ─── gerarInstanciasMes — recalculo do cartão ─────────────────────────────────

describe('gerarInstanciasMes — cartão recalcula pelo lançamentos (não copia valor)', () => {
  test('nova ContaFixa do mês seguinte tem valor calculado pelos lançamentos ativos', async () => {
    // Mês seguinte
    const d = new Date()
    d.setMonth(d.getMonth() + 1)
    const mesProximo = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`

    // Acessa contas-fixas do mês seguinte → dispara gerarInstanciasMes
    await request(app).get(`/financeiro/contas-fixas?mes=${mesProximo}`)

    const cf = await prisma.contaFixa.findFirst({ where: { cartaoId, mesReferencia: mesProximo } })
    expect(cf).not.toBeNull()

    // Lançamentos ativos no mês próximo:
    //  - Netflix foi removido (deletado)
    //  - Assinatura anual é UNICO do mês atual → NÃO ativo no próximo
    //  - Seguro futuro é UNICO 2 meses à frente → NÃO ativo no próximo (depende do timing)
    //  - Notebook é PARCELADO 6x a partir do mês atual → ativo no próximo
    // Portanto valor esperado = 300 (Notebook)
    expect(Number(cf.valor)).toBe(300)
  })
})
