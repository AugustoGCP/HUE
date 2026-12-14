/**
 * Testes unitários — M1: controle de `status` em atualizar()
 *
 * Contrato (correção cirúrgica do mass assignment):
 *   contas-fixas.service.atualizar(id, dados) / contas-variaveis.service.atualizar(id, dados)
 *   - `status` PODE ser editado para valores válidos (ex.: VENCIDO, PENDENTE)
 *   - `status` NUNCA pode ser 'PAGO' via atualizar — marcar como paga exige dar baixa
 *     (que gera o DEBITO e checa saldo). PAGO via atualizar → ValidationError, nada é gravado.
 *   - status fora do enum → ValidationError('Status inválido.')
 *
 * Prisma completamente mockado; sem conexão com banco.
 */

const mockPrisma = {
  contaFixa:     { update: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn() },
  contaVariavel: { update: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn() },
  movimentacao:  { findMany: jest.fn().mockResolvedValue([]) },
  banco:         { findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  $transaction:  jest.fn(async (fn) => fn(mockPrisma)),
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const { ValidationError } = require('../../../lib/errors')
const contasFixas     = require('../../../services/contas-fixas.service')
const contasVariaveis = require('../../../services/contas-variaveis.service')

const REGISTRO_FIXA = {
  id: 1, descricao: 'Internet', valor: 100, status: 'PENDENTE',
  bancoId: null, categoriaId: null, vencimento: 10,
  mesReferencia: '2026-05', recorrencia: 'MENSAL', deletadoEm: null,
}
const REGISTRO_VARIAVEL = {
  id: 1, descricao: 'Padaria', valor: 100, status: 'PENDENTE',
  bancoId: 20, categoriaId: null, data: new Date('2026-05-10'),
  origem: 'MANUAL', deletadoEm: null,
}

// Campos obrigatórios válidos para cada entidade (atualizar valida antes de gravar)
const FIXA_BASE     = { descricao: 'Internet', valor: 100, vencimento: 10, recorrencia: 'MENSAL' }
const VARIAVEL_BASE = { descricao: 'Padaria', valor: 100, data: '2026-05-10', bancoId: 20 }

beforeEach(() => {
  jest.clearAllMocks()
  mockPrisma.contaFixa.findUnique.mockResolvedValue(REGISTRO_FIXA)
  mockPrisma.contaFixa.findFirst.mockResolvedValue(REGISTRO_FIXA)
  mockPrisma.contaFixa.update.mockResolvedValue(REGISTRO_FIXA)
  mockPrisma.contaVariavel.findUnique.mockResolvedValue(REGISTRO_VARIAVEL)
  mockPrisma.contaVariavel.findFirst.mockResolvedValue(REGISTRO_VARIAVEL)
  mockPrisma.contaVariavel.update.mockResolvedValue(REGISTRO_VARIAVEL)
  mockPrisma.movimentacao.findMany.mockResolvedValue([])
})

// ─── Contas Fixas ───────────────────────────────────────────────────────────

describe('contas-fixas.service.atualizar — controle de status', () => {
  test('BLOQUEIA status PAGO (exige baixa) e NÃO grava', async () => {
    await expect(
      contasFixas.atualizar(1, { ...FIXA_BASE, status: 'PAGO' })
    ).rejects.toThrow(ValidationError)
    expect(mockPrisma.contaFixa.update).not.toHaveBeenCalled()
  })

  test('REJEITA status fora do enum', async () => {
    await expect(
      contasFixas.atualizar(1, { ...FIXA_BASE, status: 'PAGO_PARCIAL' })
    ).rejects.toThrow('Status inválido.')
    expect(mockPrisma.contaFixa.update).not.toHaveBeenCalled()
  })

  test('PERMITE status válido não-PAGO (VENCIDO) e grava', async () => {
    await contasFixas.atualizar(1, { ...FIXA_BASE, status: 'VENCIDO' })
    expect(mockPrisma.contaFixa.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'VENCIDO' }) })
    )
  })

  test('CONTROLE — atualiza os demais campos quando não há status', async () => {
    await contasFixas.atualizar(1, { ...FIXA_BASE, descricao: 'Nova desc' })
    const arg = mockPrisma.contaFixa.update.mock.calls[0][0]
    expect(arg.data).toEqual(expect.objectContaining({ descricao: 'Nova desc' }))
    expect(arg.data).not.toHaveProperty('status')
  })
})

// ─── Contas Variáveis ─────────────────────────────────────────────────────────

describe('contas-variaveis.service.atualizar — controle de status', () => {
  test('BLOQUEIA status PAGO (exige baixa) e NÃO grava', async () => {
    await expect(
      contasVariaveis.atualizar(1, { ...VARIAVEL_BASE, status: 'PAGO' })
    ).rejects.toThrow(ValidationError)
    expect(mockPrisma.contaVariavel.update).not.toHaveBeenCalled()
  })

  test('REJEITA status fora do enum', async () => {
    await expect(
      contasVariaveis.atualizar(1, { ...VARIAVEL_BASE, status: 'ZZZ' })
    ).rejects.toThrow('Status inválido.')
    expect(mockPrisma.contaVariavel.update).not.toHaveBeenCalled()
  })

  test('PERMITE status válido não-PAGO (VENCIDO) e grava', async () => {
    await contasVariaveis.atualizar(1, { ...VARIAVEL_BASE, status: 'VENCIDO' })
    expect(mockPrisma.contaVariavel.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ status: 'VENCIDO' }) })
    )
  })

  test('CONTROLE — atualiza os demais campos quando não há status', async () => {
    await contasVariaveis.atualizar(1, { ...VARIAVEL_BASE, descricao: 'Nova desc' })
    const arg = mockPrisma.contaVariavel.update.mock.calls[0][0]
    expect(arg.data).toEqual(expect.objectContaining({ descricao: 'Nova desc' }))
    expect(arg.data).not.toHaveProperty('status')
  })
})
