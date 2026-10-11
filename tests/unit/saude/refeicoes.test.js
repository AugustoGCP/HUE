/**
 * Testes unitários — saude-refeicoes.service.js
 */

const mockTx = {
  refeicao:       { create: jest.fn(), update: jest.fn(), delete: jest.fn() },
  refeicaoItem:   {},
  contaVariavel:  { create: jest.fn(), delete: jest.fn() },
  movimentacao:   { create: jest.fn(), updateMany: jest.fn() },
  despenca:       { findFirst: jest.fn(), update: jest.fn() }
}

const mockPrisma = {
  refeicao:  { findMany: jest.fn(), findUnique: jest.fn() },
  alimento:  { findUnique: jest.fn() },
  $transaction: jest.fn(fn => fn(mockTx))
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const {
  listarDia, criar, remover, calcTotaisRefeicao, calcNutrientesDia, LABEL_TIPO
} = require('../../../services/saude-refeicoes.service')

beforeEach(() => jest.clearAllMocks())

// ── Helpers puros ─────────────────────────────────────────────────────────────

describe('calcTotaisRefeicao', () => {
  test('soma macros de múltiplos itens', () => {
    const itens = [
      { calorias: 100, proteina: 20, carboidrato: 10, gordura: 5 },
      { calorias: 200, proteina: 30, carboidrato: 20, gordura: 8 }
    ]
    expect(calcTotaisRefeicao(itens)).toEqual({ calorias: 300, proteina: 50, carboidrato: 30, gordura: 13 })
  })

  test('retorna zeros para lista vazia', () => {
    expect(calcTotaisRefeicao([])).toEqual({ calorias: 0, proteina: 0, carboidrato: 0, gordura: 0 })
  })
})

describe('calcNutrientesDia', () => {
  test('soma totais das refeições', () => {
    const refeicoes = [
      { totais: { calorias: 300, proteina: 40, carboidrato: 50, gordura: 10 } },
      { totais: { calorias: 500, proteina: 60, carboidrato: 80, gordura: 15 } }
    ]
    expect(calcNutrientesDia(refeicoes)).toEqual({ calorias: 800, proteina: 100, carboidrato: 130, gordura: 25 })
  })
})

describe('LABEL_TIPO', () => {
  test('contém todos os tipos', () => {
    expect(LABEL_TIPO.ALMOCO).toBe('Almoço')
    expect(LABEL_TIPO.CAFE_DA_MANHA).toBe('Café da Manhã')
    expect(LABEL_TIPO.JANTAR).toBe('Jantar')
  })
})

// ── listarDia ─────────────────────────────────────────────────────────────────

describe('listarDia', () => {
  test('retorna refeições formatadas', async () => {
    mockPrisma.refeicao.findMany.mockResolvedValue([{
      id: 1, data: new Date(), tipo: 'ALMOCO', local: 'CASA', observacao: null,
      itens: [{
        id: 10, quantidade: '150', calorias: '165', proteina: '31',
        carboidrato: '0', gordura: '3.6', alimento: { id: 5, nome: 'Frango' }
      }],
      contaVariavel: null
    }])
    const r = await listarDia('2026-05-13')
    expect(r).toHaveLength(1)
    expect(r[0].labelTipo).toBe('Almoço')
    expect(r[0].totais.calorias).toBe(165)
  })
})

// ── criar — validações ────────────────────────────────────────────────────────

describe('criar — validações', () => {
  test('lança erro se data ausente', async () => {
    await expect(criar({ tipo: 'ALMOCO' })).rejects.toThrow('Data obrigatória')
  })

  test('lança erro se tipo ausente', async () => {
    await expect(criar({ data: '2026-05-13' })).rejects.toThrow('Tipo de refeição obrigatório')
  })

  test('CASA: lança erro se sem itens', async () => {
    await expect(criar({ data: '2026-05-13', tipo: 'ALMOCO', local: 'CASA', itens: [] }))
      .rejects.toThrow('pelo menos um item')
  })

  test('FORA: lança erro se sem banco', async () => {
    await expect(criar({ data: '2026-05-13', tipo: 'ALMOCO', local: 'FORA', valor: 50 }))
      .rejects.toThrow('Banco obrigatório')
  })

  test('FORA: lança erro se sem valor', async () => {
    await expect(criar({ data: '2026-05-13', tipo: 'ALMOCO', local: 'FORA', bancoId: 1 }))
      .rejects.toThrow('Valor obrigatório')
  })
})

// ── criar — FORA ──────────────────────────────────────────────────────────────

describe('criar — FORA', () => {
  test('cria ContaVariavel + Movimentacao + Refeicao', async () => {
    mockTx.contaVariavel.create.mockResolvedValue({ id: 10 })
    mockTx.movimentacao.create.mockResolvedValue({})
    mockTx.refeicao.create.mockResolvedValue({
      id: 1, tipo: 'JANTAR', local: 'FORA', data: new Date(), observacao: null,
      itens: [], contaVariavel: { id: 10, valor: '45.90', descricao: 'Refeição — Jantar' }
    })
    const r = await criar({ data: '2026-05-13', tipo: 'JANTAR', local: 'FORA', bancoId: 1, valor: '45,90' })
    expect(mockTx.contaVariavel.create).toHaveBeenCalledTimes(1)
    expect(mockTx.movimentacao.create).toHaveBeenCalledTimes(1)
    expect(mockTx.refeicao.create).toHaveBeenCalledTimes(1)
    expect(r.local).toBe('FORA')
  })
})

// ── criar — CASA ──────────────────────────────────────────────────────────────

describe('criar — CASA', () => {
  test('cria Refeicao com itens e subtrai despença', async () => {
    const alimento = {
      id: 5, nome: 'Frango',
      calorias: 165, proteina: 31, carboidrato: 0, gordura: 3.6
    }
    mockPrisma.alimento.findUnique.mockResolvedValue(alimento)
    mockTx.refeicao.create.mockResolvedValue({
      id: 2, tipo: 'ALMOCO', local: 'CASA', data: new Date(), observacao: null,
      itens: [{ id: 20, quantidade: '150', calorias: '247.5', proteina: '46.5', carboidrato: '0', gordura: '5.4', alimento }],
      contaVariavel: null
    })
    mockTx.despenca.findFirst.mockResolvedValue({ id: 1, qtdAtual: '500' })
    mockTx.despenca.update.mockResolvedValue({})

    const r = await criar({
      data: '2026-05-13', tipo: 'ALMOCO', local: 'CASA',
      itens: [{ alimentoId: 5, quantidade: 150 }]
    })
    expect(mockTx.refeicao.create).toHaveBeenCalledTimes(1)
    expect(mockTx.despenca.update).toHaveBeenCalledTimes(1)
    expect(r.naoEncontradosNaDespenca).toEqual([])
  })

  test('avisa se alimento não está na despença (sem falhar)', async () => {
    const alimento = { id: 5, nome: 'Frango', calorias: 165, proteina: 31, carboidrato: 0, gordura: 3.6 }
    mockPrisma.alimento.findUnique.mockResolvedValue(alimento)
    mockTx.refeicao.create.mockResolvedValue({
      id: 2, tipo: 'ALMOCO', local: 'CASA', data: new Date(), observacao: null,
      itens: [{ id: 20, quantidade: '150', calorias: '247.5', proteina: '46.5', carboidrato: '0', gordura: '5.4', alimento }],
      contaVariavel: null
    })
    mockTx.despenca.findFirst.mockResolvedValue(null)

    const r = await criar({
      data: '2026-05-13', tipo: 'ALMOCO', local: 'CASA',
      itens: [{ alimentoId: 5, quantidade: 150 }]
    })
    expect(r.naoEncontradosNaDespenca).toContain('Frango')
  })
})

// ── remover ───────────────────────────────────────────────────────────────────

describe('remover', () => {
  test('lança NotFoundError se não existe', async () => {
    mockPrisma.refeicao.findUnique.mockResolvedValue(null)
    await expect(remover(999)).rejects.toThrow('não encontrada')
  })

  test('FORA: soft-deleta movimentacao, deleta contaVariavel, deleta refeicao', async () => {
    mockPrisma.refeicao.findUnique.mockResolvedValue({
      id: 1, local: 'FORA', contaVariavelId: 10,
      itens: [], contaVariavel: {}
    })
    mockTx.movimentacao.updateMany.mockResolvedValue({})
    mockTx.refeicao.update.mockResolvedValue({})
    mockTx.contaVariavel.delete.mockResolvedValue({})
    mockTx.refeicao.delete.mockResolvedValue({})

    await expect(remover(1)).resolves.not.toThrow()
    expect(mockTx.movimentacao.updateMany).toHaveBeenCalledTimes(1)
    expect(mockTx.contaVariavel.delete).toHaveBeenCalledTimes(1)
  })

  test('CASA: reverte despença ao remover', async () => {
    const alimento = { id: 5, nome: 'Frango' }
    mockPrisma.refeicao.findUnique.mockResolvedValue({
      id: 2, local: 'CASA', contaVariavelId: null,
      itens: [{ id: 20, quantidade: '150', alimento }],
      contaVariavel: null
    })
    mockTx.despenca.findFirst.mockResolvedValue({ id: 1, qtdAtual: '350' })
    mockTx.despenca.update.mockResolvedValue({})
    mockTx.refeicao.delete.mockResolvedValue({})

    await remover(2)
    expect(mockTx.despenca.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { qtdAtual: 500 } })
    )
  })
})
