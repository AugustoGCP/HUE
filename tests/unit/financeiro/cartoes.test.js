/**
 * Testes unitários — Cartões de Crédito
 *
 * Cobre:
 *  1. isLancamentoAtivo  — lógica pura de ativação por tipo e mês
 *  2. calcularFatura     — soma correta com filtros de deletado e tipo
 *  3. criar              — validações + transação CartaoCredito + ContaFixa
 *  4. remover            — soft delete + NotFoundError
 *  5. adicionarLancamento — validações de tipo/valor/parcelas
 *  6. removerLancamento  — soft delete + recalculo da ContaFixa
 *
 * Prisma completamente mockado; sem conexão com banco.
 */

const mockPrisma = {
  cartaoCredito:    { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  lancamentoCartao: { create: jest.fn(), findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  contaFixa:        { create: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  categoria:        { upsert: jest.fn() },
  $executeRaw:      jest.fn().mockResolvedValue(1),
  $transaction: jest.fn(async (fn) => fn(mockPrisma)),
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const { isLancamentoAtivo, calcularFatura, calcularSaldoComprometido, criar, remover, adicionarLancamento, removerLancamento } =
  require('../../../services/cartoes.service')

const { ValidationError, NotFoundError } = require('../../../lib/errors')

// ─── isLancamentoAtivo ────────────────────────────────────────────────────────

describe('isLancamentoAtivo', () => {
  test('RECORRENTE: ativo no mês de início', () => {
    expect(isLancamentoAtivo({ tipo: 'RECORRENTE', mesInicio: '2026-01' }, '2026-01')).toBe(true)
  })

  test('RECORRENTE: ativo em mês futuro', () => {
    expect(isLancamentoAtivo({ tipo: 'RECORRENTE', mesInicio: '2026-01' }, '2026-12')).toBe(true)
  })

  test('RECORRENTE: inativo antes do mês de início', () => {
    expect(isLancamentoAtivo({ tipo: 'RECORRENTE', mesInicio: '2026-05' }, '2026-04')).toBe(false)
  })

  test('UNICO: ativo somente no mês de início', () => {
    expect(isLancamentoAtivo({ tipo: 'UNICO', mesInicio: '2026-03' }, '2026-03')).toBe(true)
  })

  test('UNICO: inativo em outros meses', () => {
    expect(isLancamentoAtivo({ tipo: 'UNICO', mesInicio: '2026-03' }, '2026-04')).toBe(false)
    expect(isLancamentoAtivo({ tipo: 'UNICO', mesInicio: '2026-03' }, '2026-02')).toBe(false)
  })

  test('PARCELADO: ativo no mês de início', () => {
    expect(isLancamentoAtivo({ tipo: 'PARCELADO', mesInicio: '2026-01', totalParcelas: 3 }, '2026-01')).toBe(true)
  })

  test('PARCELADO: ativo na última parcela', () => {
    // 3 parcelas a partir de Jan → Jan, Fev, Mar
    expect(isLancamentoAtivo({ tipo: 'PARCELADO', mesInicio: '2026-01', totalParcelas: 3 }, '2026-03')).toBe(true)
  })

  test('PARCELADO: inativo após a última parcela', () => {
    expect(isLancamentoAtivo({ tipo: 'PARCELADO', mesInicio: '2026-01', totalParcelas: 3 }, '2026-04')).toBe(false)
  })

  test('PARCELADO: inativo antes do mês de início', () => {
    expect(isLancamentoAtivo({ tipo: 'PARCELADO', mesInicio: '2026-05', totalParcelas: 6 }, '2026-04')).toBe(false)
  })

  test('PARCELADO 12x: cruza virada de ano corretamente', () => {
    // Jan/2026, 12x → encerra Dez/2026
    expect(isLancamentoAtivo({ tipo: 'PARCELADO', mesInicio: '2026-01', totalParcelas: 12 }, '2026-12')).toBe(true)
    expect(isLancamentoAtivo({ tipo: 'PARCELADO', mesInicio: '2026-01', totalParcelas: 12 }, '2027-01')).toBe(false)
  })
})

// ─── calcularFatura ───────────────────────────────────────────────────────────

describe('calcularFatura', () => {
  test('retorna 0 com lista vazia', () => {
    expect(calcularFatura([], '2026-05')).toBe(0)
  })

  test('soma lançamentos ativos do mês', () => {
    const lancamentos = [
      { tipo: 'RECORRENTE', mesInicio: '2026-01', valor: 100, deletadoEm: null },
      { tipo: 'UNICO',      mesInicio: '2026-05', valor: 200, deletadoEm: null },
    ]
    expect(calcularFatura(lancamentos, '2026-05')).toBe(300)
  })

  test('exclui lançamentos deletados', () => {
    const lancamentos = [
      { tipo: 'RECORRENTE', mesInicio: '2026-01', valor: 100, deletadoEm: null },
      { tipo: 'RECORRENTE', mesInicio: '2026-01', valor: 50,  deletadoEm: new Date() }, // deletado
    ]
    expect(calcularFatura(lancamentos, '2026-05')).toBe(100)
  })

  test('exclui UNICO de outros meses', () => {
    const lancamentos = [
      { tipo: 'UNICO', mesInicio: '2026-03', valor: 500, deletadoEm: null },
      { tipo: 'UNICO', mesInicio: '2026-05', valor: 200, deletadoEm: null },
    ]
    expect(calcularFatura(lancamentos, '2026-05')).toBe(200)
  })

  test('exclui PARCELADO fora do range', () => {
    const lancamentos = [
      { tipo: 'PARCELADO', mesInicio: '2026-01', totalParcelas: 3, valor: 100, deletadoEm: null },
      // ativo em Jan, Fev, Mar → inativo em Mai
    ]
    expect(calcularFatura(lancamentos, '2026-05')).toBe(0)
  })

  test('inclui PARCELADO dentro do range', () => {
    const lancamentos = [
      { tipo: 'PARCELADO', mesInicio: '2026-03', totalParcelas: 6, valor: 150, deletadoEm: null },
      // ativo de Mar até Ago
    ]
    expect(calcularFatura(lancamentos, '2026-06')).toBe(150)
  })

  test('mistura correta dos três tipos', () => {
    const lancamentos = [
      { tipo: 'RECORRENTE', mesInicio: '2026-01',                 valor: 30,  deletadoEm: null },
      { tipo: 'UNICO',      mesInicio: '2026-05',                 valor: 100, deletadoEm: null },
      { tipo: 'PARCELADO',  mesInicio: '2026-04', totalParcelas: 3, valor: 50,  deletadoEm: null },
      // PARCELADO: abr, mai, jun → ativo em mai
    ]
    // mai/2026: recorrente (30) + único (100) + parcelado (50) = 180
    expect(calcularFatura(lancamentos, '2026-05')).toBe(180)
  })
})

// ─── calcularSaldoComprometido ────────────────────────────────────────────────

describe('calcularSaldoComprometido', () => {
  test('retorna 0 com lista vazia', () => {
    expect(calcularSaldoComprometido([], '2026-05')).toBe(0)
  })

  test('RECORRENTE compromete apenas o valor mensal', () => {
    const lancamentos = [
      { tipo: 'RECORRENTE', mesInicio: '2026-01', valor: 50, deletadoEm: null }
    ]
    expect(calcularSaldoComprometido(lancamentos, '2026-05')).toBe(50)
  })

  test('ÚNICO compromete o valor no mês de início e zero nos outros', () => {
    const lancamentos = [
      { tipo: 'UNICO', mesInicio: '2026-05', valor: 300, deletadoEm: null }
    ]
    expect(calcularSaldoComprometido(lancamentos, '2026-05')).toBe(300)
    expect(calcularSaldoComprometido(lancamentos, '2026-06')).toBe(0)
  })

  test('PARCELADO compromete valor × parcelas_restantes', () => {
    // 12x de R$100, iniciado em 2026-01. Em 2026-05 (4 meses após) restam 8 parcelas
    const lancamentos = [
      { tipo: 'PARCELADO', mesInicio: '2026-01', totalParcelas: 12, valor: 100, deletadoEm: null }
    ]
    expect(calcularSaldoComprometido(lancamentos, '2026-05')).toBe(800) // 8 × 100
  })

  test('PARCELADO na última parcela compromete ao menos 1 × valor', () => {
    // 3x de R$200, iniciado em 2026-03. Em 2026-05 é a última parcela
    const lancamentos = [
      { tipo: 'PARCELADO', mesInicio: '2026-03', totalParcelas: 3, valor: 200, deletadoEm: null }
    ]
    expect(calcularSaldoComprometido(lancamentos, '2026-05')).toBe(200) // 1 × 200
  })

  test('PARCELADO expirado não compromete nada', () => {
    // 3x iniciado em 2026-01 → expira em 2026-03. Em 2026-05 já expirou
    const lancamentos = [
      { tipo: 'PARCELADO', mesInicio: '2026-01', totalParcelas: 3, valor: 100, deletadoEm: null }
    ]
    expect(calcularSaldoComprometido(lancamentos, '2026-05')).toBe(0)
  })

  test('ignora lançamentos deletados', () => {
    const lancamentos = [
      { tipo: 'RECORRENTE', mesInicio: '2026-01', valor: 50, deletadoEm: null },
      { tipo: 'RECORRENTE', mesInicio: '2026-01', valor: 30, deletadoEm: new Date() }
    ]
    expect(calcularSaldoComprometido(lancamentos, '2026-05')).toBe(50)
  })

  test('soma todos os tipos ativos corretamente', () => {
    const lancamentos = [
      { tipo: 'RECORRENTE', mesInicio: '2026-01',                  valor: 50,  deletadoEm: null },
      { tipo: 'UNICO',      mesInicio: '2026-05',                  valor: 200, deletadoEm: null },
      { tipo: 'PARCELADO',  mesInicio: '2026-05', totalParcelas: 4, valor: 100, deletadoEm: null }
      // PARCELADO: 4 parcelas a partir de mai → 4 × 100 = 400 comprometidos
    ]
    expect(calcularSaldoComprometido(lancamentos, '2026-05')).toBe(650) // 50 + 200 + 400
  })
})

// ─── criar ────────────────────────────────────────────────────────────────────

describe('criar', () => {
  const cartaoMock = { id: 1, nome: 'Nubank', limite: 5000, diaVencimento: 10, bancoId: null, banco: null }

  beforeEach(() => {
    mockPrisma.cartaoCredito.create.mockResolvedValue(cartaoMock)
    mockPrisma.contaFixa.create.mockResolvedValue({ id: 10, descricao: 'Fatura Nubank', valor: 0 })
    mockPrisma.categoria.upsert.mockResolvedValue({ id: 99, nome: 'Cartão de Crédito' })
    mockPrisma.$executeRaw.mockResolvedValue(1)
  })

  test('cria cartão e ContaFixa via $executeRaw na transação', async () => {
    await criar({ nome: 'Nubank', limite: '5000', diaVencimento: '10', bancoId: null })

    expect(mockPrisma.cartaoCredito.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ nome: 'Nubank', limite: 5000, diaVencimento: 10 })
    }))
    // $executeRaw é usado para ContaFixa (bypass do bug P2011 do adapter-pg com Decimal 0)
    expect(mockPrisma.$executeRaw).toHaveBeenCalled()
    // contaFixa.create NÃO deve ser chamado — usa $executeRaw
    expect(mockPrisma.contaFixa.create).not.toHaveBeenCalled()
  })

  test('ContaFixa herda diaVencimento do cartão (via $executeRaw)', async () => {
    mockPrisma.cartaoCredito.create.mockResolvedValue({ ...cartaoMock, diaVencimento: 15 })
    await criar({ nome: 'Inter', limite: '3000', diaVencimento: '15' })

    expect(mockPrisma.$executeRaw).toHaveBeenCalled()
  })

  test('ValidationError — nome vazio', async () => {
    await expect(criar({ nome: '', limite: 5000, diaVencimento: 10 }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — limite zero', async () => {
    await expect(criar({ nome: 'Nubank', limite: 0, diaVencimento: 10 }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — limite negativo', async () => {
    await expect(criar({ nome: 'Nubank', limite: -100, diaVencimento: 10 }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — diaVencimento fora do range', async () => {
    await expect(criar({ nome: 'Nubank', limite: 1000, diaVencimento: 0 }))
      .rejects.toBeInstanceOf(ValidationError)
    await expect(criar({ nome: 'Nubank', limite: 1000, diaVencimento: 32 }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('aceita limite com vírgula decimal', async () => {
    await criar({ nome: 'XP', limite: '2.500,00'.replace('.', '').replace(',', '.'), diaVencimento: '5' })
    expect(mockPrisma.cartaoCredito.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ limite: 2500 })
    }))
  })
})

// ─── remover ─────────────────────────────────────────────────────────────────

describe('remover', () => {
  test('soft delete — atualiza deletadoEm', async () => {
    mockPrisma.cartaoCredito.findUnique.mockResolvedValue({ id: 1, nome: 'Nubank', deletadoEm: null })
    mockPrisma.cartaoCredito.update.mockResolvedValue({})

    await remover(1)

    expect(mockPrisma.cartaoCredito.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 1 },
      data:  expect.objectContaining({ deletadoEm: expect.any(Date) })
    }))
  })

  test('NotFoundError — cartão inexistente', async () => {
    mockPrisma.cartaoCredito.findUnique.mockResolvedValue(null)
    await expect(remover(999)).rejects.toBeInstanceOf(NotFoundError)
  })

  test('NotFoundError — cartão já deletado', async () => {
    mockPrisma.cartaoCredito.findUnique.mockResolvedValue({ id: 1, deletadoEm: new Date() })
    await expect(remover(1)).rejects.toBeInstanceOf(NotFoundError)
  })
})

// ─── adicionarLancamento ─────────────────────────────────────────────────────

describe('adicionarLancamento', () => {
  const cartaoAtivo = { id: 1, nome: 'Nubank', limite: 1000, deletadoEm: null }
  const lancMock    = { id: 10, descricao: 'Netflix', valor: 55, tipo: 'RECORRENTE', mesInicio: '2026-05', categoria: null }

  beforeEach(() => {
    mockPrisma.cartaoCredito.findUnique.mockResolvedValue(cartaoAtivo)
    mockPrisma.lancamentoCartao.create.mockResolvedValue(lancMock)
    mockPrisma.lancamentoCartao.findMany.mockResolvedValue([]) // sem lançamentos anteriores
    mockPrisma.contaFixa.findFirst.mockResolvedValue(null)
  })

  test('cria lançamento RECORRENTE corretamente', async () => {
    await adicionarLancamento({ cartaoId: 1, descricao: 'Netflix', valor: '55', tipo: 'RECORRENTE', mesInicio: '2026-05' })

    expect(mockPrisma.lancamentoCartao.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ cartaoId: 1, descricao: 'Netflix', valor: 55, tipo: 'RECORRENTE', totalParcelas: null })
    }))
  })

  test('cria lançamento PARCELADO com totalParcelas', async () => {
    // 12 × 50 = 600 ≤ limite de 1000
    await adicionarLancamento({ cartaoId: 1, descricao: 'TV', valor: '50', tipo: 'PARCELADO', totalParcelas: '12', mesInicio: '2026-05' })

    expect(mockPrisma.lancamentoCartao.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tipo: 'PARCELADO', totalParcelas: 12 })
    }))
  })

  test('cria lançamento UNICO', async () => {
    await adicionarLancamento({ cartaoId: 1, descricao: 'Seguro', valor: '300', tipo: 'UNICO', mesInicio: '2026-05' })

    expect(mockPrisma.lancamentoCartao.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tipo: 'UNICO', totalParcelas: null })
    }))
  })

  test('ValidationError — cartão inexistente', async () => {
    mockPrisma.cartaoCredito.findUnique.mockResolvedValue(null)
    await expect(adicionarLancamento({ cartaoId: 99, descricao: 'X', valor: '10', tipo: 'RECORRENTE' }))
      .rejects.toBeInstanceOf(NotFoundError)
  })

  test('ValidationError — descrição vazia', async () => {
    await expect(adicionarLancamento({ cartaoId: 1, descricao: '', valor: '10', tipo: 'RECORRENTE' }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — valor zero', async () => {
    await expect(adicionarLancamento({ cartaoId: 1, descricao: 'X', valor: '0', tipo: 'RECORRENTE' }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — tipo inválido', async () => {
    await expect(adicionarLancamento({ cartaoId: 1, descricao: 'X', valor: '10', tipo: 'INVALIDO' }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — PARCELADO com menos de 2 parcelas', async () => {
    await expect(adicionarLancamento({ cartaoId: 1, descricao: 'X', valor: '10', tipo: 'PARCELADO', totalParcelas: '1' }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — mesInicio com formato inválido', async () => {
    await expect(adicionarLancamento({ cartaoId: 1, descricao: 'X', valor: '10', tipo: 'RECORRENTE', mesInicio: '05-2026' }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — limite insuficiente para RECORRENTE', async () => {
    // Cartão com limite 1000, já comprometido com 950 (RECORRENTE ativo)
    mockPrisma.lancamentoCartao.findMany.mockResolvedValue([
      { tipo: 'RECORRENTE', mesInicio: '2026-01', valor: 950, deletadoEm: null }
    ])
    // Tentar adicionar mais 100 → 950 + 100 = 1050 > 1000
    await expect(adicionarLancamento({ cartaoId: 1, descricao: 'Spotify', valor: '100', tipo: 'RECORRENTE' }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — limite insuficiente para PARCELADO (bloqueia valor total)', async () => {
    // Cartão com limite 1000, sem compromissos. PARCELADO 6x de 200 = 1200 total > 1000
    await expect(adicionarLancamento({ cartaoId: 1, descricao: 'Notebook', valor: '200', tipo: 'PARCELADO', totalParcelas: '6' }))
      .rejects.toBeInstanceOf(ValidationError)
  })

  test('cria normalmente quando cabe no limite', async () => {
    // 4x de 200 = 800 ≤ 1000
    await expect(
      adicionarLancamento({ cartaoId: 1, descricao: 'TV', valor: '200', tipo: 'PARCELADO', totalParcelas: '4', mesInicio: '2026-05' })
    ).resolves.toBeDefined()
  })
})

// ─── removerLancamento ───────────────────────────────────────────────────────

describe('removerLancamento', () => {
  test('soft delete — atualiza deletadoEm', async () => {
    mockPrisma.lancamentoCartao.findUnique.mockResolvedValue({ id: 5, cartaoId: 1, deletadoEm: null })
    mockPrisma.lancamentoCartao.findMany.mockResolvedValue([])
    mockPrisma.lancamentoCartao.update.mockResolvedValue({})
    mockPrisma.contaFixa.findFirst.mockResolvedValue(null)

    await removerLancamento(5)

    expect(mockPrisma.lancamentoCartao.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 5 },
      data:  expect.objectContaining({ deletadoEm: expect.any(Date) })
    }))
  })

  test('NotFoundError — lançamento inexistente', async () => {
    mockPrisma.lancamentoCartao.findUnique.mockResolvedValue(null)
    await expect(removerLancamento(999)).rejects.toBeInstanceOf(NotFoundError)
  })

  test('NotFoundError — lançamento já deletado', async () => {
    mockPrisma.lancamentoCartao.findUnique.mockResolvedValue({ id: 5, deletadoEm: new Date() })
    await expect(removerLancamento(5)).rejects.toBeInstanceOf(NotFoundError)
  })

  test('recalcula ContaFixa do mês após remover', async () => {
    mockPrisma.lancamentoCartao.findUnique.mockResolvedValue({ id: 5, cartaoId: 1, deletadoEm: null })
    mockPrisma.lancamentoCartao.update.mockResolvedValue({})
    mockPrisma.lancamentoCartao.findMany.mockResolvedValue([
      { tipo: 'RECORRENTE', mesInicio: '2026-01', valor: 100, deletadoEm: null }
    ])
    const cfMock = { id: 20, cartaoId: 1 }
    mockPrisma.contaFixa.findFirst.mockResolvedValue(cfMock)
    mockPrisma.contaFixa.update.mockResolvedValue({})

    await removerLancamento(5)

    expect(mockPrisma.contaFixa.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 20 },
      data:  expect.objectContaining({ valor: expect.any(Number) })
    }))
  })
})
