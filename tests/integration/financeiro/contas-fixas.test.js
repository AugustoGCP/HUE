/**
 * Testes de integração — Contas Fixas
 * Banco usado: DATABASE_URL_TEST (hue_test).
 * Cobre POST   /financeiro/api/contas-fixas          (criar sem banco, sem saldo)
 *      PUT    /financeiro/api/contas-fixas/:id       (atualizar)
 *      DELETE /financeiro/api/contas-fixas/:id       (remover)
 *      PATCH  /financeiro/api/contas-fixas/:id/baixa (dar baixa com banco + saldo)
 *      GET    /financeiro/contas-fixas               (renderização com dados reais)
 *
 * Regras de negócio (novas):
 *  - Criar NÃO exige bancoId, NÃO verifica saldo, NÃO cria Movimentacao
 *  - Dar baixa exige bancoId, verifica saldo >= valor, cria Movimentacao DEBITO
 *  - Excluir faz soft-delete das movimentações vinculadas (reverte o débito)
 */

jest.mock('../../../lib/prisma', () => require('../../harness/prisma').createTestPrisma())

const request = require('supertest')
const prisma  = require('../../../lib/prisma')
const { createTestApp } = require('../../harness/app')
const { saldoBanco }    = require('../../harness/saldo')

let app
let banco
let categoria

beforeAll(async () => {
  app = createTestApp([['/financeiro', require('../../../routes/financeiro')]])
  banco     = await prisma.banco.create({ data: { nome: `Banco CF Test ${Date.now()}` } })
  categoria = await prisma.categoria.create({ data: { nome: `Cat CF Test ${Date.now()}` } })

  // Creditar saldo inicial de R$ 100.000 no banco de teste
  await prisma.movimentacao.create({
    data: {
      bancoId:   banco.id,
      tipo:      'CREDITO',
      valor:     100000,
      descricao: 'Saldo inicial teste',
      data:      new Date()
    }
  })
})

afterAll(async () => {
  // Limpa movimentações primeiro (FK)
  await prisma.movimentacao.deleteMany({ where: { bancoId: banco.id } })
  await prisma.contaFixa.deleteMany({ where: { OR: [{ bancoId: banco.id }, { bancoId: null }] } })
  await prisma.categoria.delete({ where: { id: categoria.id } }).catch(() => {})
  await prisma.banco.delete({ where: { id: banco.id } }).catch(() => {})
  await prisma.$disconnect()
})

// ─── GET /financeiro/contas-fixas ─────────────────────────────────────────────

describe('GET /financeiro/contas-fixas', () => {
  test('200 — renderiza a página', async () => {
    const res = await request(app).get('/financeiro/contas-fixas')
    expect(res.status).toBe(200)
    expect(res.text).toContain('Contas Fixas')
  })
})

// ─── POST /financeiro/api/contas-fixas ────────────────────────────────────────

describe('POST /financeiro/api/contas-fixas', () => {
  test('201 — cria conta fixa SEM bancoId (nova regra)', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Conta Integ', valor: 350, vencimento: 5, recorrencia: 'MENSAL', categoriaId: categoria.id })

    expect(res.status).toBe(201)
    expect(res.body.descricao).toBe('Conta Integ')
    expect(res.body.bancoId).toBeNull()
    expect(res.body.status).toBe('PENDENTE')
    expect(res.body.categoria.id).toBe(categoria.id)

    const cf = await prisma.contaFixa.findFirst({ where: { descricao: 'Conta Integ' } })
    expect(cf).not.toBeNull()
    expect(Number(cf.valor)).toBe(350)
    expect(cf.vencimento).toBe(5)
    expect(cf.bancoId).toBeNull()
  })

  test('NÃO cria Movimentacao ao criar (nova regra)', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Sem Mov Integ', valor: 200, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(201)
    const cfId = res.body.id

    const mov = await prisma.movimentacao.findFirst({
      where: { contaFixaId: cfId, tipo: 'DEBITO', deletadoEm: null }
    })
    expect(mov).toBeNull()
  })

  test('saldo do banco NÃO é afetado ao criar (nova regra)', async () => {
    const saldoAntes = await saldoBanco(banco.id)

    await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Nao Abate Saldo', valor: 500, vencimento: 15, recorrencia: 'UNICA' })

    const saldoDepois = await saldoBanco(banco.id)
    expect(saldoDepois).toBe(saldoAntes)
  })

  test('201 — cria sem categoria', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Sem Cat Integ', valor: 100, vencimento: 20, recorrencia: 'UNICA' })

    expect(res.status).toBe(201)
    expect(res.body.categoriaId).toBeNull()
  })

  test('400 — descrição ausente', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ valor: 100, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(400)
  })

  test('400 — vencimento inválido (0)', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'X', valor: 100, vencimento: 0, recorrencia: 'MENSAL' })

    expect(res.status).toBe(400)
  })

  test('400 — recorrência inválida', async () => {
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'X', valor: 100, vencimento: 10, recorrencia: 'QUINZENAL' })

    expect(res.status).toBe(400)
  })
})

// ─── PATCH /financeiro/api/contas-fixas/:id/baixa ────────────────────────────

describe('PATCH /financeiro/api/contas-fixas/:id/baixa', () => {
  let cfPendente

  beforeAll(async () => {
    // Cria conta fixa PENDENTE via API (sem banco)
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Baixa Integ', valor: 250, vencimento: 5, recorrencia: 'MENSAL' })
    cfPendente = res.body
  })

  test('200 — dar baixa com saldo suficiente', async () => {
    const res = await request(app)
      .patch(`/financeiro/api/contas-fixas/${cfPendente.id}/baixa`)
      .send({ bancoId: banco.id })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('PAGO')
    expect(res.body.bancoId).toBe(banco.id)
  })

  test('cria Movimentacao DEBITO vinculada à ContaFixa ao dar baixa', async () => {
    const mov = await prisma.movimentacao.findFirst({
      where: { contaFixaId: cfPendente.id, tipo: 'DEBITO', deletadoEm: null }
    })
    expect(mov).not.toBeNull()
    expect(Number(mov.valor)).toBe(250)
    expect(mov.bancoId).toBe(banco.id)
  })

  test('saldo do banco é abatido após dar baixa', async () => {
    // Cria outra conta para testar o abatimento
    const criarRes = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Abate Baixa', valor: 100, vencimento: 10, recorrencia: 'MENSAL' })
    expect(criarRes.status).toBe(201)

    const saldoAntes = await saldoBanco(banco.id)

    const baixaRes = await request(app)
      .patch(`/financeiro/api/contas-fixas/${criarRes.body.id}/baixa`)
      .send({ bancoId: banco.id })
    expect(baixaRes.status).toBe(200)

    const saldoDepois = await saldoBanco(banco.id)
    expect(saldoDepois).toBe(saldoAntes - 100)
  })

  test('400 — saldo insuficiente (banco zerado)', async () => {
    const bancoSemSaldo = await prisma.banco.create({ data: { nome: `Banco Sem Saldo ${Date.now()}` } })

    const criarRes = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Sem Saldo Baixa', valor: 500, vencimento: 1, recorrencia: 'MENSAL' })
    expect(criarRes.status).toBe(201)

    try {
      const res = await request(app)
        .patch(`/financeiro/api/contas-fixas/${criarRes.body.id}/baixa`)
        .send({ bancoId: bancoSemSaldo.id })

      expect(res.status).toBe(400)
      expect(res.body.erro).toMatch(/saldo insuficiente/i)
    } finally {
      await prisma.contaFixa.delete({ where: { id: criarRes.body.id } }).catch(() => {})
      await prisma.banco.delete({ where: { id: bancoSemSaldo.id } }).catch(() => {})
    }
  })

  test('400 — conta já está paga', async () => {
    // cfPendente já foi paga no primeiro teste
    const res = await request(app)
      .patch(`/financeiro/api/contas-fixas/${cfPendente.id}/baixa`)
      .send({ bancoId: banco.id })

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/já está paga/i)
  })

  test('400 — banco ausente', async () => {
    const criarRes = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Sem Banco Baixa', valor: 50, vencimento: 1, recorrencia: 'MENSAL' })

    const res = await request(app)
      .patch(`/financeiro/api/contas-fixas/${criarRes.body.id}/baixa`)
      .send({})

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/banco/i)
  })

  test('404 — conta não encontrada', async () => {
    const res = await request(app)
      .patch('/financeiro/api/contas-fixas/999999/baixa')
      .send({ bancoId: banco.id })

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })
})

// ─── PUT /financeiro/api/contas-fixas/:id ─────────────────────────────────────

describe('PUT /financeiro/api/contas-fixas/:id', () => {
  let cfId

  beforeAll(async () => {
    const cf = await prisma.contaFixa.create({
      data: { descricao: 'Antes Edição', valor: 200, vencimento: 8, recorrencia: 'MENSAL' }
    })
    cfId = cf.id
  })

  test('200 — atualiza e persiste no banco', async () => {
    const res = await request(app)
      .put(`/financeiro/api/contas-fixas/${cfId}`)
      .send({ descricao: 'Depois Edição', valor: 250, vencimento: 12, recorrencia: 'SEMANAL' })

    expect(res.status).toBe(200)
    expect(res.body.descricao).toBe('Depois Edição')
    expect(Number(res.body.valor)).toBe(250)
    expect(res.body.vencimento).toBe(12)

    const cf = await prisma.contaFixa.findUnique({ where: { id: cfId } })
    expect(cf.descricao).toBe('Depois Edição')
    expect(cf.recorrencia).toBe('SEMANAL')
  })

  test('200 — atualiza status para VENCIDO', async () => {
    const res = await request(app)
      .put(`/financeiro/api/contas-fixas/${cfId}`)
      .send({ descricao: 'Depois Edição', valor: 250, vencimento: 12, recorrencia: 'SEMANAL', status: 'VENCIDO' })

    expect(res.status).toBe(200)
    expect(res.body.status).toBe('VENCIDO')

    const cf = await prisma.contaFixa.findUnique({ where: { id: cfId } })
    expect(cf.status).toBe('VENCIDO')
  })

  test('404 — id inexistente', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-fixas/999999')
      .send({ descricao: 'X', valor: 100, vencimento: 10, recorrencia: 'MENSAL' })

    expect(res.status).toBe(404)
  })
})

// ─── DELETE /financeiro/api/contas-fixas/:id ──────────────────────────────────

describe('DELETE /financeiro/api/contas-fixas/:id', () => {
  test('200 — remove conta fixa do banco', async () => {
    const cf = await prisma.contaFixa.create({
      data: { descricao: 'Para Excluir', valor: 99, vencimento: 28, recorrencia: 'UNICA' }
    })

    const res = await request(app).delete(`/financeiro/api/contas-fixas/${cf.id}`)

    expect(res.status).toBe(200)
    expect(res.body.ok).toBe(true)

    const deleted = await prisma.contaFixa.findUnique({ where: { id: cf.id } })
    expect(deleted).toBeNull()
  })

  test('soft-deleta Movimentacao vinculada ao excluir, revertendo o débito no saldo', async () => {
    // Cria conta fixa e dá baixa (para gerar a Movimentacao DEBITO)
    const criarRes = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Excluir e Reverter', valor: 300, vencimento: 3, recorrencia: 'MENSAL' })
    expect(criarRes.status).toBe(201)
    const cfId = criarRes.body.id

    // Dar baixa para criar a Movimentacao
    const baixaRes = await request(app)
      .patch(`/financeiro/api/contas-fixas/${cfId}/baixa`)
      .send({ bancoId: banco.id })
    expect(baixaRes.status).toBe(200)

    const movAntes = await prisma.movimentacao.findFirst({
      where: { contaFixaId: cfId, tipo: 'DEBITO', deletadoEm: null }
    })
    expect(movAntes).not.toBeNull()

    const saldoAntes = await saldoBanco(banco.id)

    await request(app).delete(`/financeiro/api/contas-fixas/${cfId}`)

    const saldoDepois = await saldoBanco(banco.id)
    expect(saldoDepois).toBe(saldoAntes + 300)

    // Movimentacao deve estar soft-deletada
    const movDepois = await prisma.movimentacao.findFirst({
      where: { id: movAntes.id }
    })
    expect(movDepois.deletadoEm).not.toBeNull()
  })

  test('conta excluída não aparece no GET /contas-fixas', async () => {
    const cf = await prisma.contaFixa.create({
      data: { descricao: 'Para Excluir GET', valor: 77, vencimento: 15, recorrencia: 'MENSAL' }
    })

    await request(app).delete(`/financeiro/api/contas-fixas/${cf.id}`)

    const res = await request(app).get('/financeiro/contas-fixas')
    expect(res.status).toBe(200)
    expect(res.text).not.toContain('Para Excluir GET')
  })

  test('404 — id inexistente', async () => {
    const res = await request(app).delete('/financeiro/api/contas-fixas/999999')

    expect(res.status).toBe(404)
    expect(res.body.erro).toMatch(/não encontrada/i)
  })

  test('404 — segunda exclusão da mesma conta', async () => {
    const cf = await prisma.contaFixa.create({
      data: { descricao: 'Dupla Exclusão', valor: 50, vencimento: 1, recorrencia: 'MENSAL' }
    })

    await request(app).delete(`/financeiro/api/contas-fixas/${cf.id}`)
    const res = await request(app).delete(`/financeiro/api/contas-fixas/${cf.id}`)

    expect(res.status).toBe(404)
  })

  test('400 — id não numérico', async () => {
    const res = await request(app).delete('/financeiro/api/contas-fixas/xyz')

    expect(res.status).toBe(400)
    expect(res.body.erro).toMatch(/id/i)
  })
})

// ─── Recorrência Mensal ───────────────────────────────────────────────────────

describe('Recorrência Mensal (gerarInstanciasMes via GET)', () => {
  const mesMaio  = '2026-05'
  const mesJunho = '2026-06'
  const mesJulho = '2026-07'

  test('conta MENSAL criada em maio aparece automaticamente em junho ao acessar a página', async () => {
    // Cria conta MENSAL em maio
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Aluguel Recorrente', valor: 1200, vencimento: 10, recorrencia: 'MENSAL', mesReferencia: mesMaio })
    expect(res.status).toBe(201)
    expect(res.body.mesReferencia).toBe(mesMaio)

    // Acessa a página de junho — deve gerar instância automaticamente
    const pageRes = await request(app).get(`/financeiro/contas-fixas?mes=${mesJunho}`)
    expect(pageRes.status).toBe(200)
    expect(pageRes.text).toContain('Aluguel Recorrente')

    // Verifica no banco que a instância de junho foi criada
    const cfJunho = await prisma.contaFixa.findFirst({
      where: { descricao: 'Aluguel Recorrente', mesReferencia: mesJunho }
    })
    expect(cfJunho).not.toBeNull()
    expect(cfJunho.status).toBe('PENDENTE')
    expect(Number(cfJunho.valor)).toBe(1200)
    expect(cfJunho.vencimento).toBe(10)
  })

  test('conta MENSAL propaga por múltiplos meses (maio → junho → julho)', async () => {
    // Junho já foi gerado no teste anterior. Agora acessamos julho.
    const pageRes = await request(app).get(`/financeiro/contas-fixas?mes=${mesJulho}`)
    expect(pageRes.status).toBe(200)

    const cfJulho = await prisma.contaFixa.findFirst({
      where: { descricao: 'Aluguel Recorrente', mesReferencia: mesJulho }
    })
    expect(cfJulho).not.toBeNull()
    expect(cfJulho.status).toBe('PENDENTE')
    expect(Number(cfJulho.valor)).toBe(1200)
  })

  test('não duplica ao acessar o mesmo mês duas vezes', async () => {
    // Acessa junho novamente
    await request(app).get(`/financeiro/contas-fixas?mes=${mesJunho}`)
    await request(app).get(`/financeiro/contas-fixas?mes=${mesJunho}`)

    const contas = await prisma.contaFixa.findMany({
      where: { descricao: 'Aluguel Recorrente', mesReferencia: mesJunho }
    })
    expect(contas).toHaveLength(1)
  })

  test('conta UNICA NÃO recorre para o mês seguinte', async () => {
    // Cria conta UNICA em maio
    const res = await request(app)
      .post('/financeiro/api/contas-fixas')
      .send({ descricao: 'Reparo Único', valor: 300, vencimento: 20, recorrencia: 'UNICA', mesReferencia: mesMaio })
    expect(res.status).toBe(201)

    // Acessa junho
    await request(app).get(`/financeiro/contas-fixas?mes=${mesJunho}`)

    // Não deve existir em junho
    const cfJunho = await prisma.contaFixa.findFirst({
      where: { descricao: 'Reparo Único', mesReferencia: mesJunho }
    })
    expect(cfJunho).toBeNull()
  })

  test('instância gerada reflete valor editado no mês anterior', async () => {
    // Edita o valor da instância de junho (Aluguel Recorrente)
    const cfJunho = await prisma.contaFixa.findFirst({
      where: { descricao: 'Aluguel Recorrente', mesReferencia: mesJunho }
    })

    await request(app)
      .put(`/financeiro/api/contas-fixas/${cfJunho.id}`)
      .send({ descricao: 'Aluguel Recorrente', valor: 1500, vencimento: 10, recorrencia: 'MENSAL' })

    // Agora gerar agosto a partir de julho (que tem 1200)
    // Primeiro, acessa agosto
    const mesAgosto = '2026-08'
    await request(app).get(`/financeiro/contas-fixas?mes=${mesAgosto}`)

    const cfAgosto = await prisma.contaFixa.findFirst({
      where: { descricao: 'Aluguel Recorrente', mesReferencia: mesAgosto }
    })
    expect(cfAgosto).not.toBeNull()
    // Agosto veio de julho (1200), não de junho editado (1500)
    // Porque o sistema pega a instância mais recente anterior ao mês alvo
    // julho (1200) é mais recente que junho (1500)? Não — julho < agosto, e julho=1200
    // Mas julho veio de junho original (1200), enquanto junho foi editado para 1500 DEPOIS
    // Na verdade: a query ordena por mesReferencia desc, então pega julho (1200) primeiro
    expect(Number(cfAgosto.valor)).toBe(1200)
  })

  test('conta MENSAL com status PAGO no mês anterior gera nova instância PENDENTE', async () => {
    // Dá baixa na instância de julho
    const cfJulho = await prisma.contaFixa.findFirst({
      where: { descricao: 'Aluguel Recorrente', mesReferencia: mesJulho }
    })
    await request(app)
      .patch(`/financeiro/api/contas-fixas/${cfJulho.id}/baixa`)
      .send({ bancoId: banco.id })

    // Verifica que julho está PAGO
    const cfJulhoAtualizado = await prisma.contaFixa.findUnique({ where: { id: cfJulho.id } })
    expect(cfJulhoAtualizado.status).toBe('PAGO')

    // Gera setembro (que depende de agosto)
    // Primeiro precisa gerar agosto se não existir
    const mesSetembro = '2026-09'
    await request(app).get(`/financeiro/contas-fixas?mes=${'2026-08'}`)
    await request(app).get(`/financeiro/contas-fixas?mes=${mesSetembro}`)

    const cfSetembro = await prisma.contaFixa.findFirst({
      where: { descricao: 'Aluguel Recorrente', mesReferencia: mesSetembro }
    })
    expect(cfSetembro).not.toBeNull()
    expect(cfSetembro.status).toBe('PENDENTE')
  })
})

// ─── Ordenação ────────────────────────────────────────────────────────────────

describe('ordenação — contas fixas retornam do maior vencimento para o menor', () => {
  const ContasFixasService = require('../../../services/contas-fixas.service')
  let ids = []

  beforeAll(async () => {
    const vencimentos = [4, 5, 10]
    for (const v of vencimentos) {
      const cf = await prisma.contaFixa.create({
        data: {
          descricao:   `Ord Venc ${v}`,
          valor:       1,
          vencimento:  v,
          recorrencia: 'UNICA',
          mesReferencia: '2025-06',
          categoriaId: categoria.id
        }
      })
      ids.push(cf.id)
    }
  })

  afterAll(async () => {
    await prisma.contaFixa.deleteMany({ where: { id: { in: ids } } })
  })

  test('contas vêm em ordem decrescente de vencimento', async () => {
    const lista = await ContasFixasService.listar('2025-06')
    const doTeste = lista.filter(cf => ids.includes(cf.id))
    expect(doTeste).toHaveLength(3)
    expect(doTeste[0].vencimento >= doTeste[1].vencimento).toBe(true)
    expect(doTeste[1].vencimento >= doTeste[2].vencimento).toBe(true)
  })

  test('vencimento 10 aparece antes do vencimento 5', async () => {
    const lista = await ContasFixasService.listar('2025-06')
    const doTeste = lista.filter(cf => ids.includes(cf.id))
    const idx10 = doTeste.findIndex(cf => cf.vencimento === 10)
    const idx5  = doTeste.findIndex(cf => cf.vencimento === 5)
    expect(idx10).toBeLessThan(idx5)
  })

  test('vencimento 5 aparece antes do vencimento 4', async () => {
    const lista = await ContasFixasService.listar('2025-06')
    const doTeste = lista.filter(cf => ids.includes(cf.id))
    const idx5 = doTeste.findIndex(cf => cf.vencimento === 5)
    const idx4 = doTeste.findIndex(cf => cf.vencimento === 4)
    expect(idx5).toBeLessThan(idx4)
  })
})

