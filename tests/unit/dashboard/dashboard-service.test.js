/**
 * Testes unitários — DashboardService.resumo()
 * Prisma completamente mockado; sem conexão com banco.
 * Verifica agregações, alertas e passagem correta dos KPIs.
 */

const AGORA = new Date('2026-05-15T12:00:00.000Z')

// ─── Fixtures ─────────────────────────────────────────────────────────────────

const bancoA = {
  id: 1, nome: 'Banco A', saldoReal: null, saldoRealEm: null,
  movimentacoes: [
    { tipo: 'CREDITO', valor: '3000' },
    { tipo: 'DEBITO',  valor: '500'  }
  ]
}
const bancoB = {
  id: 2, nome: 'Banco B', saldoReal: '1200', saldoRealEm: new Date(),
  movimentacoes: [
    { tipo: 'CREDITO', valor: '1000' },
    { tipo: 'DEBITO',  valor: '200'  }
  ]
}
const bancoNeg = {
  id: 3, nome: 'Banco Neg', saldoReal: null, saldoRealEm: null,
  movimentacoes: [
    { tipo: 'DEBITO', valor: '500' }
  ]
}

// ContaFixa do mês atual
const cfPendente = {
  valor: '400', status: 'PENDENTE', vencimento: 10, descricao: 'Internet',
  categoria: { nome: 'Telecom' }
}
const cfVencida = {
  valor: '200', status: 'VENCIDO', vencimento: 5, descricao: 'Agua',
  categoria: null
}
const cfPaga = {
  valor: '600', status: 'PAGO', vencimento: 1, descricao: 'Aluguel',
  categoria: { nome: 'Moradia' }
}

// ContaVariavel — maio 2026 (mês de AGORA)
function cv(dataIso, valor, categoriaNome = null) {
  return {
    data:      new Date(dataIso + 'T12:00:00.000Z'),
    valor,
    categoria: categoriaNome ? { nome: categoriaNome } : null
  }
}

const mockPrisma = {
  banco: {
    findMany: jest.fn()
  },
  contaFixa: {
    findMany: jest.fn()
  },
  contaVariavel: {
    findMany: jest.fn()
  },
  movimentacao: {
    findMany: jest.fn()
  }
}

jest.mock('../../../lib/prisma', () => mockPrisma)

// Stub ContasFixasService.listar — retorna o que o mock configurar
jest.mock('../../../services/contas-fixas.service', () => {
  const real = jest.requireActual('../../../services/contas-fixas.service')
  return {
    ...real,
    listar: jest.fn()
  }
})

const ContasFixasService = require('../../../services/contas-fixas.service')
const { resumo }         = require('../../../services/dashboard.service')

// ─── Helpers ──────────────────────────────────────────────────────────────────

function setupDefault() {
  mockPrisma.banco.findMany.mockResolvedValue([bancoA, bancoB])
  ContasFixasService.listar.mockResolvedValue([cfPendente, cfPaga])
  mockPrisma.contaVariavel.findMany.mockResolvedValue([
    cv('2026-05-01', 100, 'Alimentação'),
    cv('2026-05-10', 200, 'Transporte')
  ])
  mockPrisma.movimentacao.findMany.mockResolvedValue([])
}

beforeEach(() => {
  jest.clearAllMocks()
  setupDefault()
})

// ─── totalSaldo ───────────────────────────────────────────────────────────────

describe('totalSaldo', () => {
  test('soma os saldos de todos os bancos', async () => {
    // bancoA: 3000 - 500 = 2500, bancoB: 1000 - 200 = 800 → total = 3300
    const { totalSaldo } = await resumo(AGORA)
    expect(totalSaldo).toBeCloseTo(3300)
  })

  test('banco sem movimentações contribui com zero', async () => {
    mockPrisma.banco.findMany.mockResolvedValue([
      { id: 1, nome: 'Vazio', saldoReal: null, saldoRealEm: null, movimentacoes: [] }
    ])
    const { totalSaldo } = await resumo(AGORA)
    expect(totalSaldo).toBe(0)
  })

  test('banco com saldo negativo subtrai do total', async () => {
    mockPrisma.banco.findMany.mockResolvedValue([bancoA, bancoNeg])
    // bancoA: 2500, bancoNeg: -500 → total = 2000
    const { totalSaldo } = await resumo(AGORA)
    expect(totalSaldo).toBeCloseTo(2000)
  })
})

// ─── bancos ───────────────────────────────────────────────────────────────────

describe('bancos', () => {
  test('retorna saldo calculado por banco', async () => {
    const { bancos } = await resumo(AGORA)
    const a = bancos.find(b => b.id === 1)
    const b = bancos.find(b => b.id === 2)
    expect(a.saldo).toBeCloseTo(2500)
    expect(b.saldo).toBeCloseTo(800)
  })

  test('saldoReal nulo é preservado como null', async () => {
    const { bancos } = await resumo(AGORA)
    expect(bancos.find(b => b.id === 1).saldoReal).toBeNull()
  })

  test('saldoReal numérico é convertido de Decimal para number', async () => {
    const { bancos } = await resumo(AGORA)
    const b = bancos.find(b => b.id === 2)
    expect(typeof b.saldoReal).toBe('number')
    expect(b.saldoReal).toBeCloseTo(1200)
  })
})

// ─── kpisFixas ────────────────────────────────────────────────────────────────

describe('kpisFixas', () => {
  test('totalGeral soma todas as contas fixas do mês', async () => {
    // cfPendente 400 + cfPaga 600 = 1000
    const { kpisFixas } = await resumo(AGORA)
    expect(kpisFixas.totalGeral).toBeCloseTo(1000)
  })

  test('totalPago filtra apenas status PAGO', async () => {
    const { kpisFixas } = await resumo(AGORA)
    expect(kpisFixas.totalPago).toBeCloseTo(600)
  })

  test('totalPendente filtra apenas status PENDENTE', async () => {
    const { kpisFixas } = await resumo(AGORA)
    expect(kpisFixas.totalPendente).toBeCloseTo(400)
  })

  test('totalVencido é zero quando não há contas vencidas', async () => {
    const { kpisFixas } = await resumo(AGORA)
    expect(kpisFixas.totalVencido).toBe(0)
  })
})

// ─── kpisVariaveis ────────────────────────────────────────────────────────────

describe('kpisVariaveis', () => {
  test('totalMes soma contas variáveis do mês de AGORA', async () => {
    // 100 + 200 = 300
    const { kpisVariaveis } = await resumo(AGORA)
    expect(kpisVariaveis.totalMes).toBeCloseTo(300)
  })

  test('lançamentos do mês correto são contados', async () => {
    const { kpisVariaveis } = await resumo(AGORA)
    expect(kpisVariaveis.lancamentos).toBe(2)
  })

  test('contas variáveis de outros meses não entram no total', async () => {
    mockPrisma.contaVariavel.findMany.mockResolvedValue([
      cv('2026-04-10', 999, 'Fora'),   // mês anterior
      cv('2026-05-01', 100, 'Dentro')
    ])
    const { kpisVariaveis } = await resumo(AGORA)
    expect(kpisVariaveis.totalMes).toBeCloseTo(100)
    expect(kpisVariaveis.lancamentos).toBe(1)
  })
})

// ─── alertas ──────────────────────────────────────────────────────────────────

describe('alertas', () => {
  test('contasVencidas lista contas com status VENCIDO', async () => {
    ContasFixasService.listar.mockResolvedValue([cfVencida, cfPaga])
    const { alertas } = await resumo(AGORA)
    expect(alertas.contasVencidas).toHaveLength(1)
    expect(alertas.contasVencidas[0].descricao).toBe('Agua')
  })

  test('bancosNegativos lista bancos com saldo < 0', async () => {
    mockPrisma.banco.findMany.mockResolvedValue([bancoA, bancoNeg])
    const { alertas } = await resumo(AGORA)
    expect(alertas.bancosNegativos).toHaveLength(1)
    expect(alertas.bancosNegativos[0].nome).toBe('Banco Neg')
  })

  test('bancosComDivergencia detecta diferença acima de 0.01', async () => {
    const bancoDiv = {
      id: 10, nome: 'Div', saldoReal: '800', saldoRealEm: new Date(),
      movimentacoes: [{ tipo: 'CREDITO', valor: '1000' }]  // saldo sistema = 1000, real = 800
    }
    mockPrisma.banco.findMany.mockResolvedValue([bancoDiv])
    const { alertas } = await resumo(AGORA)
    expect(alertas.bancosComDivergencia).toHaveLength(1)
    expect(alertas.bancosComDivergencia[0].nome).toBe('Div')
  })

  test('banco conciliado sem divergência não aparece em bancosComDivergencia', async () => {
    const bancoConcil = {
      id: 11, nome: 'OK', saldoReal: '800', saldoRealEm: new Date(),
      movimentacoes: [{ tipo: 'CREDITO', valor: '800' }]  // saldo sistema = 800, real = 800
    }
    mockPrisma.banco.findMany.mockResolvedValue([bancoConcil])
    const { alertas } = await resumo(AGORA)
    expect(alertas.bancosComDivergencia).toHaveLength(0)
  })

  test('alertas.total é a soma dos três tipos de alerta', async () => {
    mockPrisma.banco.findMany.mockResolvedValue([bancoA, bancoNeg])
    ContasFixasService.listar.mockResolvedValue([cfVencida, cfPaga])
    const { alertas } = await resumo(AGORA)
    // 1 vencida + 1 negativo + 0 divergência = 2
    expect(alertas.total).toBe(2)
  })

  test('sem alertas: total é zero', async () => {
    mockPrisma.banco.findMany.mockResolvedValue([bancoA])
    ContasFixasService.listar.mockResolvedValue([cfPaga])
    const { alertas } = await resumo(AGORA)
    expect(alertas.total).toBe(0)
    expect(alertas.contasVencidas).toHaveLength(0)
    expect(alertas.bancosNegativos).toHaveLength(0)
    expect(alertas.bancosComDivergencia).toHaveLength(0)
  })
})

// ─── movimentacoesRecentes ────────────────────────────────────────────────────

describe('movimentacoesRecentes', () => {
  test('retorna as movimentações fornecidas pelo Prisma', async () => {
    const mov = [
      { id: 1, tipo: 'CREDITO', valor: '500', descricao: 'Salário', data: new Date(), banco: { nome: 'Banco A' } }
    ]
    mockPrisma.movimentacao.findMany.mockResolvedValue(mov)
    const { movimentacoesRecentes } = await resumo(AGORA)
    expect(movimentacoesRecentes).toHaveLength(1)
    expect(movimentacoesRecentes[0].tipo).toBe('CREDITO')
  })

  test('lista vazia quando não há movimentações', async () => {
    mockPrisma.movimentacao.findMany.mockResolvedValue([])
    const { movimentacoesRecentes } = await resumo(AGORA)
    expect(movimentacoesRecentes).toHaveLength(0)
  })
})

// ─── mes ──────────────────────────────────────────────────────────────────────

describe('mes', () => {
  test('retorna mês no formato YYYY-MM baseado em agora', async () => {
    const { mes } = await resumo(AGORA)
    expect(mes).toBe('2026-05')
  })

  test('usa new Date() quando agora não é passado', async () => {
    // Não injeta agora — garante que não lança erro
    await expect(resumo()).resolves.toHaveProperty('mes')
  })
})
