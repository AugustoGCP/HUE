/**
 * Testes unitários — M2: verificação de overdraft em compras.service.criar
 *
 * Contrato:
 *   criar({ mercadoId, bancoId, formaPagamento, data, itens }) verifica o saldo
 *   do banco ANTES de criar o débito (igual a contas-fixas.darBaixa):
 *     saldo = soma(CREDITO) - soma(DEBITO) das movimentações não-deletadas do banco
 *   Se saldo < total → lança ValidationError('Saldo insuficiente...') e NÃO persiste nada.
 *
 * Prisma completamente mockado; sem conexão com banco.
 */

const mockTx = {
  contaVariavel: { create: jest.fn(), delete: jest.fn() },
  movimentacao:  { create: jest.fn(), updateMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
  compra:        { create: jest.fn(), delete: jest.fn() },
  despenca:      { findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  produto:       { findUnique: jest.fn() },
  banco:         { update: jest.fn() },
}

const mockPrisma = {
  mercado:      { findUnique: jest.fn() },
  banco:        { findFirst: jest.fn(), findUnique: jest.fn() },
  movimentacao: { findMany: jest.fn() },
  compra:       { findMany: jest.fn(), findUnique: jest.fn() },
  $transaction: jest.fn((fn) => fn(mockTx)),
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const comprasService = require('../../../services/compras.service')
const { ValidationError } = require('../../../lib/errors')

// total = 2*10 + 3*10 = 50
const ITENS_VALIDOS = [
  { produtoId: '5', qtd: '2', preco: '10' },
  { produtoId: '6', qtd: '3', preco: '10' },
]

function argsValidos(overrides = {}) {
  return {
    mercadoId: 10,
    bancoId: 20,
    formaPagamento: null,
    data: '2026-05-01',
    itens: ITENS_VALIDOS,
    ...overrides,
  }
}

function fakeCompra() {
  return {
    id: 1, mercadoId: 10, bancoId: 20, formaPagamentoId: null,
    data: new Date('2026-05-01'), total: '50.00', contaVariavelId: 100,
    mercado: { id: 10, nome: 'Carrefour' },
    banco:   { id: 20, nome: 'Nubank' },
    formaPagamento: null,
    itens: [
      { id: 1, compraId: 1, produtoId: 5, qtd: '2.000', preco: '10.00', subtotal: '20.00', produto: { id: 5, nome: 'Arroz' } },
      { id: 2, compraId: 1, produtoId: 6, qtd: '3.000', preco: '10.00', subtotal: '30.00', produto: { id: 6, nome: 'Feijão' } },
    ],
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockPrisma.mercado.findUnique.mockResolvedValue({ id: 10, nome: 'Carrefour' })
  mockPrisma.banco.findFirst.mockResolvedValue({ id: 20, nome: 'Nubank' })
  mockPrisma.banco.findUnique.mockResolvedValue({ id: 20, nome: 'Nubank' })
  // despença + produto (caminho feliz)
  mockTx.despenca.findFirst.mockResolvedValue(null)
  mockTx.produto.findUnique.mockResolvedValue({ unidade: 'un' })
  mockTx.despenca.create.mockResolvedValue({})
  mockTx.contaVariavel.create.mockResolvedValue({ id: 100, valor: 50 })
  mockTx.movimentacao.create.mockResolvedValue({})
  mockTx.movimentacao.findMany.mockResolvedValue([])
  mockTx.compra.create.mockResolvedValue(fakeCompra())
})

describe('compras.service.criar — verificação de saldo (overdraft)', () => {
  test('saldo insuficiente → lança ValidationError e NÃO persiste', async () => {
    // saldo do banco = 0 (nenhuma movimentação) < total 50
    mockPrisma.movimentacao.findMany.mockResolvedValue([])

    await expect(comprasService.criar(argsValidos())).rejects.toThrow(/Saldo insuficiente/)

    expect(mockPrisma.$transaction).not.toHaveBeenCalled()
    expect(mockTx.compra.create).not.toHaveBeenCalled()
    expect(mockTx.contaVariavel.create).not.toHaveBeenCalled()
    expect(mockTx.movimentacao.create).not.toHaveBeenCalled()
  })

  test('saldo insuficiente → erro é instância de ValidationError', async () => {
    // saldo = 100 crédito - 80 débito = 20 < total 50
    mockPrisma.movimentacao.findMany.mockResolvedValue([
      { tipo: 'CREDITO', valor: 100, deletadoEm: null },
      { tipo: 'DEBITO',  valor: 80,  deletadoEm: null },
    ])

    await expect(comprasService.criar(argsValidos())).rejects.toBeInstanceOf(ValidationError)
    expect(mockPrisma.$transaction).not.toHaveBeenCalled()
  })

  test('saldo suficiente → cria normalmente (não lança)', async () => {
    // saldo = 200 crédito ≥ total 50
    mockPrisma.movimentacao.findMany.mockResolvedValue([
      { tipo: 'CREDITO', valor: 200, deletadoEm: null },
    ])

    await expect(comprasService.criar(argsValidos())).resolves.toBeDefined()

    expect(mockPrisma.$transaction).toHaveBeenCalled()
    expect(mockTx.compra.create).toHaveBeenCalled()
  })

  test('saldo exatamente igual ao total → permite (não lança)', async () => {
    // saldo = 50 == total 50
    mockPrisma.movimentacao.findMany.mockResolvedValue([
      { tipo: 'CREDITO', valor: 50, deletadoEm: null },
    ])

    await expect(comprasService.criar(argsValidos())).resolves.toBeDefined()
    expect(mockTx.compra.create).toHaveBeenCalled()
  })
})
