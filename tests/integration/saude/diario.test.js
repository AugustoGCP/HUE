/**
 * Testes de integração — Saúde > Diário (refeições + exercícios)
 * Banco usado: DATABASE_URL_TEST (hue_test).
 *
 * Cobre:
 *  1. Criar exercício via POST /saude/api/exercicios
 *  2. Remover exercício via DELETE /saude/api/exercicios/:id
 *  3. Criar refeição FORA → cria ContaVariavel + Movimentacao
 *  4. Remover refeição FORA → soft-delete movimentação
 *  5. Criar refeição CASA → subtrai da despença
 *  6. GET /saude/api/resumo → estrutura correta com exercício e refeição
 */

jest.mock('../../../lib/prisma', () => require('../../harness/prisma').createTestPrisma())

const request = require('supertest')
const prisma  = require('../../../lib/prisma')
const { createTestApp } = require('../../harness/app')
const { csrfToken }     = require('../../harness/csrf')

const DATA_TESTE = '2026-01-20'
const csrf = csrfToken

// O nome do produto deve bater com o nome do alimento para despença funcionar
const NOME_ALIMENTO = `FrangoInteg${Date.now()}`

let app, banco, alimento, produto

beforeAll(async () => {
  app = createTestApp([['/saude', require('../../../routes/saude')]])
  banco    = await prisma.banco.create({ data: { nome: `Banco Saude Integ ${Date.now()}` } })
  alimento = await prisma.alimento.create({
    data: { nome: NOME_ALIMENTO, calorias: 165, proteina: 31, carboidrato: 0, gordura: 3.6 }
  })
  // Produto com mesmo nome — a despença é linkada por produto.nome = alimento.nome
  produto = await prisma.produto.create({ data: { nome: NOME_ALIMENTO, unidade: 'g' } })

  // Saldo inicial no banco para refeições FORA
  await prisma.movimentacao.create({
    data: { bancoId: banco.id, tipo: 'CREDITO', valor: 5000, descricao: 'Saldo inicial teste', data: new Date() }
  })
})

afterAll(async () => {
  // Limpa exercícios criados na data de teste
  await prisma.exercicioLog.deleteMany({ where: { data: { gte: new Date(`${DATA_TESTE}T00:00:00Z`), lt: new Date(`${DATA_TESTE}T23:59:59Z`) } } })

  // Limpa refeições da data de teste e dependências
  const refs = await prisma.refeicao.findMany({ where: { data: { gte: new Date(`${DATA_TESTE}T00:00:00Z`), lt: new Date(`${DATA_TESTE}T23:59:59Z`) } }, include: { contaVariavel: true } })
  for (const r of refs) {
    await prisma.refeicaoItem.deleteMany({ where: { refeicaoId: r.id } })
    if (r.contaVariavelId) {
      await prisma.movimentacao.deleteMany({ where: { contaVariavelId: r.contaVariavelId } })
      await prisma.contaVariavel.delete({ where: { id: r.contaVariavelId } }).catch(() => {})
    }
    await prisma.refeicao.delete({ where: { id: r.id } }).catch(() => {})
  }

  // Limpa despença do produto de teste
  await prisma.despenca.deleteMany({ where: { produtoId: produto.id } })

  // Limpa movimentações do banco de teste
  await prisma.movimentacao.deleteMany({ where: { bancoId: banco.id } })
  await prisma.banco.delete({ where: { id: banco.id } }).catch(() => {})
  await prisma.alimento.delete({ where: { id: alimento.id } }).catch(() => {})
  await prisma.produto.delete({ where: { id: produto.id } }).catch(() => {})

  await prisma.$disconnect()
})

// ── 1. Criar exercício ────────────────────────────────────────────────────────

test('POST /saude/api/exercicios — cria log e retorna dados', async () => {
  const token = csrf()
  const res = await request(app)
    .post('/saude/api/exercicios')
    .set('X-CSRF-Token', token)
    .send({ data: DATA_TESTE, descricao: 'Corrida integ', tipo: 'CARDIO', duracao: 30, calorias: 280 })

  expect(res.status).toBe(201)
  expect(res.body).toHaveProperty('id')
  expect(res.body.descricao).toBe('Corrida integ')
  expect(res.body.duracao).toBe(30)
  expect(res.body.calorias).toBe(280)
})

// ── 2. Remover exercício ──────────────────────────────────────────────────────

test('DELETE /saude/api/exercicios/:id — remove log existente', async () => {
  const token = csrf()

  const criado = await prisma.exercicioLog.create({
    data: { data: new Date(`${DATA_TESTE}T12:00:00Z`), descricao: 'Musculação', tipo: 'MUSCULACAO', duracao: 45, calorias: 200 }
  })

  const res = await request(app)
    .delete(`/saude/api/exercicios/${criado.id}`)
    .set('X-CSRF-Token', token)

  expect(res.status).toBe(200)

  const check = await prisma.exercicioLog.findUnique({ where: { id: criado.id } })
  expect(check).toBeNull()
})

// ── 3. Refeição FORA → cria ContaVariavel + Movimentacao ─────────────────────

test('POST /saude/api/refeicoes (FORA) — cria ContaVariavel e Movimentacao', async () => {
  const token = csrf()
  const res = await request(app)
    .post('/saude/api/refeicoes')
    .set('X-CSRF-Token', token)
    .send({ data: DATA_TESTE, tipo: 'ALMOCO', local: 'FORA', bancoId: banco.id, valor: '35,90' })

  expect(res.status).toBe(201)
  expect(res.body).toHaveProperty('id')
  expect(res.body.local).toBe('FORA')

  const refeicao = await prisma.refeicao.findUnique({
    where: { id: res.body.id },
    include: { contaVariavel: { include: { movimentacoes: true } } }
  })
  expect(refeicao.contaVariavel).not.toBeNull()
  expect(refeicao.contaVariavel.movimentacoes).toHaveLength(1)
  expect(refeicao.contaVariavel.movimentacoes[0].tipo).toBe('DEBITO')
})

// ── 4. Remover refeição FORA → soft-delete movimentação ──────────────────────

test('DELETE /saude/api/refeicoes/:id (FORA) — soft-deleta movimentação', async () => {
  const token = csrf()

  // Cria via API
  const criar = await request(app)
    .post('/saude/api/refeicoes')
    .set('X-CSRF-Token', token)
    .send({ data: DATA_TESTE, tipo: 'JANTAR', local: 'FORA', bancoId: banco.id, valor: '50' })
  expect(criar.status).toBe(201)
  const refId = criar.body.id

  const refeicaoAntes = await prisma.refeicao.findUnique({ where: { id: refId }, include: { contaVariavel: true } })
  const cvId = refeicaoAntes.contaVariavel.id

  // Remove
  const del = await request(app)
    .delete(`/saude/api/refeicoes/${refId}`)
    .set('X-CSRF-Token', token)
  expect(del.status).toBe(200)

  // Verifica soft-delete da movimentação (deletadoEm preenchido)
  const movs = await prisma.movimentacao.findMany({ where: { contaVariavelId: cvId } })
  expect(movs.every(m => m.deletadoEm !== null)).toBe(true)

  // Refeição deve ter sido removida
  const check = await prisma.refeicao.findUnique({ where: { id: refId } })
  expect(check).toBeNull()
})

// ── 5. Refeição CASA → subtrai da despença ────────────────────────────────────

test('POST /saude/api/refeicoes (CASA) — subtrai quantidade da despença', async () => {
  // Garante item na despença — ligado pelo nome (produto.nome = alimento.nome)
  const depExistente = await prisma.despenca.findFirst({ where: { produtoId: produto.id } })
  if (depExistente) {
    await prisma.despenca.update({ where: { id: depExistente.id }, data: { qtdAtual: 500 } })
  } else {
    await prisma.despenca.create({ data: { produtoId: produto.id, qtdAtual: 500, qtdMinima: 0 } })
  }

  const token = csrf()
  const res = await request(app)
    .post('/saude/api/refeicoes')
    .set('X-CSRF-Token', token)
    .send({
      data:  DATA_TESTE,
      tipo:  'CAFE_DA_MANHA',
      local: 'CASA',
      itens: [{ alimentoId: alimento.id, quantidade: 150 }]
    })

  expect(res.status).toBe(201)
  expect(res.body.naoEncontradosNaDespenca).toEqual([])

  const despenca = await prisma.despenca.findFirst({ where: { produtoId: produto.id } })
  expect(Number(despenca.qtdAtual)).toBe(350) // 500 - 150
})

// ── 6. GET /saude/api/resumo → estrutura agregada ─────────────────────────────

test('GET /saude/api/resumo?data=... — retorna estrutura completa', async () => {
  const res = await request(app).get(`/saude/api/resumo?data=${DATA_TESTE}`)

  expect(res.status).toBe(200)
  expect(res.body).toHaveProperty('data', DATA_TESTE)
  expect(res.body).toHaveProperty('refeicoes')
  expect(res.body).toHaveProperty('exercicios')
  expect(res.body).toHaveProperty('nutrientes')
  expect(res.body).toHaveProperty('caloriasGastas')
  expect(res.body).toHaveProperty('balanco')
  expect(res.body.balanco).toHaveProperty('consumidas')
  expect(res.body.balanco).toHaveProperty('gastas')
  expect(res.body.balanco).toHaveProperty('liquido')

  // Exercícios e refeições criados nos testes anteriores devem aparecer
  expect(res.body.exercicios.length).toBeGreaterThanOrEqual(1)
  expect(res.body.refeicoes.length).toBeGreaterThanOrEqual(1)
  expect(res.body.caloriasGastas).toBeGreaterThan(0)
})
