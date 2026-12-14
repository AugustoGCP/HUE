/**
 * Testes unitários — M3: reverter status da conta ao excluir movimentação de baixa
 *
 * Contrato:
 *   financeiro.service.excluirMovimentacao(id) ao soft-deletar uma movimentação
 *   vinculada a uma conta (contaFixaId OU contaVariavelId não-nulo) deve, na MESMA
 *   transaction, reverter o status da conta vinculada para 'PENDENTE'.
 *   Sem vínculo (ambos null) → nenhuma conta é alterada.
 *
 * Prisma completamente mockado; sem conexão com banco.
 */

const mockTx = {
  movimentacao:      { update: jest.fn(), updateMany: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
  receitaLancamento: { updateMany: jest.fn() },
  contaFixa:         { update: jest.fn() },
  contaVariavel:     { update: jest.fn() },
  banco:             { update: jest.fn(), findUnique: jest.fn() },
}

const mockPrisma = {
  movimentacao:  { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
  banco:         { findUnique: jest.fn(), update: jest.fn() },
  contaFixa:     { update: jest.fn() },
  contaVariavel: { update: jest.fn() },
  $transaction:  jest.fn(async (fn) => fn(mockTx)),
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const financeiro = require('../../../services/financeiro.service')

function fakeMov(overrides = {}) {
  return {
    id: 1,
    bancoId: 20,
    tipo: 'DEBITO',
    valor: 50,
    contaFixaId: null,
    contaVariavelId: null,
    deletadoEm: null,
    banco: { id: 20, nome: 'Nubank' },
    ...overrides,
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockTx.movimentacao.update.mockResolvedValue({})
  mockTx.movimentacao.updateMany.mockResolvedValue({ count: 1 })
  mockTx.receitaLancamento.updateMany.mockResolvedValue({ count: 0 })
  mockTx.movimentacao.findMany.mockResolvedValue([])
  mockTx.contaFixa.update.mockResolvedValue({})
  mockTx.contaVariavel.update.mockResolvedValue({})
  mockTx.banco.update.mockResolvedValue({ id: 20, saldo: 0 })
  mockTx.banco.findUnique.mockResolvedValue({ id: 20, nome: 'Nubank' })
  mockPrisma.banco.update.mockResolvedValue({ id: 20, saldo: 0 })
  mockPrisma.banco.findUnique.mockResolvedValue({ id: 20, nome: 'Nubank' })
  mockPrisma.movimentacao.findMany.mockResolvedValue([])
})

describe('financeiro.service.excluirMovimentacao — reverte status da conta vinculada', () => {
  test('movimentação com contaFixaId → reverte ContaFixa para PENDENTE na transaction', async () => {
    const mov = fakeMov({ contaFixaId: 5, contaVariavelId: null })
    mockPrisma.movimentacao.findUnique.mockResolvedValue(mov)
    mockPrisma.movimentacao.findFirst.mockResolvedValue(mov)

    await financeiro.excluirMovimentacao(1)

    expect(mockTx.contaFixa.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 5 },
        data: expect.objectContaining({ status: 'PENDENTE' }),
      })
    )
    expect(mockTx.contaVariavel.update).not.toHaveBeenCalled()
  })

  test('movimentação com contaVariavelId → reverte ContaVariavel para PENDENTE na transaction', async () => {
    const mov = fakeMov({ contaFixaId: null, contaVariavelId: 7 })
    mockPrisma.movimentacao.findUnique.mockResolvedValue(mov)
    mockPrisma.movimentacao.findFirst.mockResolvedValue(mov)

    await financeiro.excluirMovimentacao(1)

    expect(mockTx.contaVariavel.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 7 },
        data: expect.objectContaining({ status: 'PENDENTE' }),
      })
    )
    expect(mockTx.contaFixa.update).not.toHaveBeenCalled()
  })

  test('movimentação sem vínculo (ambos null) → nenhuma conta é alterada', async () => {
    const mov = fakeMov({ contaFixaId: null, contaVariavelId: null })
    mockPrisma.movimentacao.findUnique.mockResolvedValue(mov)
    mockPrisma.movimentacao.findFirst.mockResolvedValue(mov)

    await financeiro.excluirMovimentacao(1)

    expect(mockTx.contaFixa.update).not.toHaveBeenCalled()
    expect(mockTx.contaVariavel.update).not.toHaveBeenCalled()
  })
})
