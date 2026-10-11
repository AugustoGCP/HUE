/**
 * Testes unitários — Recorrência Mensal (Contas Fixas)
 * Cobre gerarInstanciasMes() e o campo mesReferencia em listar/criar.
 * Prisma completamente mockado.
 */

const mockPrisma = {
  contaFixa:    { findMany: jest.fn(), create: jest.fn() },
  $transaction: jest.fn(async fn => fn(mockPrisma)),
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const ContasFixasService = require('../../../services/contas-fixas.service')

beforeEach(() => jest.clearAllMocks())

// ─── getMesAtual ──────────────────────────────────────────────────────────────

describe('getMesAtual', () => {
  test('retorna formato YYYY-MM', () => {
    const mes = ContasFixasService.getMesAtual()
    expect(mes).toMatch(/^\d{4}-\d{2}$/)
  })
})

// ─── listar(mes) ──────────────────────────────────────────────────────────────

describe('listar(mes)', () => {
  test('filtra por mesReferencia quando mes é informado', async () => {
    mockPrisma.contaFixa.findMany.mockResolvedValue([])

    await ContasFixasService.listar('2026-05')

    const args = mockPrisma.contaFixa.findMany.mock.calls[0][0]
    expect(args.where).toEqual({ mesReferencia: '2026-05' })
  })

  test('não filtra quando mes é undefined', async () => {
    mockPrisma.contaFixa.findMany.mockResolvedValue([])

    await ContasFixasService.listar()

    const args = mockPrisma.contaFixa.findMany.mock.calls[0][0]
    expect(args.where).toEqual({})
  })
})

// ─── criar com mesReferencia ──────────────────────────────────────────────────

describe('criar com mesReferencia', () => {
  test('usa mesReferencia informado', async () => {
    const cfMock = { id: 1, descricao: 'Teste', mesReferencia: '2026-06' }
    mockPrisma.contaFixa.create.mockResolvedValue(cfMock)

    await ContasFixasService.criar({
      descricao: 'Teste', valor: 100, vencimento: 10,
      recorrencia: 'MENSAL', mesReferencia: '2026-06'
    })

    const data = mockPrisma.contaFixa.create.mock.calls[0][0].data
    expect(data.mesReferencia).toBe('2026-06')
  })

  test('usa mês atual quando mesReferencia não informado', async () => {
    mockPrisma.contaFixa.create.mockResolvedValue({ id: 1 })

    await ContasFixasService.criar({
      descricao: 'Teste', valor: 100, vencimento: 10, recorrencia: 'MENSAL'
    })

    const data = mockPrisma.contaFixa.create.mock.calls[0][0].data
    expect(data.mesReferencia).toMatch(/^\d{4}-\d{2}$/)
  })
})

// ─── gerarInstanciasMes ───────────────────────────────────────────────────────

describe('gerarInstanciasMes', () => {
  const cfAbril = {
    id: 1, descricao: 'Aluguel', valor: 1500, vencimento: 5,
    recorrencia: 'MENSAL', categoriaId: 2, mesReferencia: '2026-04'
  }
  const cfAbrilInternet = {
    id: 2, descricao: 'Internet', valor: 120, vencimento: 15,
    recorrencia: 'MENSAL', categoriaId: 3, mesReferencia: '2026-04'
  }

  test('gera instâncias MENSAL do mês anterior para o mês alvo', async () => {
    // Nenhuma conta em maio
    mockPrisma.contaFixa.findMany
      .mockResolvedValueOnce([])                    // existentes no mês alvo
      .mockResolvedValueOnce([cfAbril, cfAbrilInternet]) // anteriores MENSAL

    mockPrisma.contaFixa.create
      .mockResolvedValueOnce({ ...cfAbril, id: 10, mesReferencia: '2026-05', status: 'PENDENTE' })
      .mockResolvedValueOnce({ ...cfAbrilInternet, id: 11, mesReferencia: '2026-05', status: 'PENDENTE' })

    const criadas = await ContasFixasService.gerarInstanciasMes('2026-05')

    expect(criadas).toHaveLength(2)
    expect(mockPrisma.contaFixa.create).toHaveBeenCalledTimes(2)

    // Verifica dados da primeira criação
    const data1 = mockPrisma.contaFixa.create.mock.calls[0][0].data
    expect(data1.descricao).toBe('Aluguel')
    expect(data1.valor).toBe(1500)
    expect(data1.mesReferencia).toBe('2026-05')
  })

  test('não duplica se já existe instância no mês alvo', async () => {
    // Aluguel já existe em maio
    const cfMaioExistente = { ...cfAbril, id: 10, mesReferencia: '2026-05' }
    mockPrisma.contaFixa.findMany
      .mockResolvedValueOnce([cfMaioExistente])  // existentes
      .mockResolvedValueOnce([cfAbril])          // anteriores

    const criadas = await ContasFixasService.gerarInstanciasMes('2026-05')

    expect(criadas).toHaveLength(0)
    expect(mockPrisma.contaFixa.create).not.toHaveBeenCalled()
  })

  test('não gera para contas UNICA', async () => {
    const cfUnica = { ...cfAbril, recorrencia: 'UNICA' }
    mockPrisma.contaFixa.findMany
      .mockResolvedValueOnce([])   // existentes
      .mockResolvedValueOnce([])   // anteriores MENSAL (UNICA não aparece)

    await ContasFixasService.gerarInstanciasMes('2026-05')

    expect(mockPrisma.contaFixa.create).not.toHaveBeenCalled()
  })

  test('não faz nada quando mes é falsy', async () => {
    await ContasFixasService.gerarInstanciasMes(null)
    await ContasFixasService.gerarInstanciasMes(undefined)
    await ContasFixasService.gerarInstanciasMes('')

    expect(mockPrisma.contaFixa.findMany).not.toHaveBeenCalled()
  })

  test('usa a instância mais recente como template', async () => {
    // Conta teve valor alterado em abril (originalmente 100 em março)
    const cfMarco  = { ...cfAbril, id: 1, valor: 100, mesReferencia: '2026-03' }
    const cfAbrilAtualizado = { ...cfAbril, id: 5, valor: 200, mesReferencia: '2026-04' }

    mockPrisma.contaFixa.findMany
      .mockResolvedValueOnce([])                            // existentes em maio
      .mockResolvedValueOnce([cfAbrilAtualizado, cfMarco])  // anteriores (desc por mesReferencia)

    mockPrisma.contaFixa.create.mockResolvedValueOnce({ id: 10 })

    await ContasFixasService.gerarInstanciasMes('2026-05')

    const data = mockPrisma.contaFixa.create.mock.calls[0][0].data
    expect(data.valor).toBe(200) // Usa o valor de abril, não março
  })
})
