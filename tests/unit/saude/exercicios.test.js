/**
 * Testes unitários — saude-exercicios.service.js + saude-exercicios-cat.service.js
 */

const mockPrisma = {
  exercicioLog:      { findMany: jest.fn(), create: jest.fn(), delete: jest.fn() },
  catalogoExercicio: { findMany: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn() }
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const ExerciciosService    = require('../../../services/saude-exercicios.service')
const ExerciciosCatService = require('../../../services/saude-exercicios-cat.service')

beforeEach(() => jest.clearAllMocks())

// ── ExerciciosService ─────────────────────────────────────────────────────────

describe('calcGastoDia', () => {
  test('soma calorias de todos os logs', () => {
    const logs = [{ calorias: 300 }, { calorias: 150 }, { calorias: 200 }]
    expect(ExerciciosService.calcGastoDia(logs)).toBe(650)
  })

  test('retorna zero para lista vazia', () => {
    expect(ExerciciosService.calcGastoDia([])).toBe(0)
  })
})

describe('listarDia', () => {
  test('retorna logs formatados', async () => {
    mockPrisma.exercicioLog.findMany.mockResolvedValue([{
      id: 1, data: new Date(), descricao: 'Corrida', tipo: 'CARDIO',
      duracao: 30, calorias: 300, observacao: null, exercicioId: null,
      exercicio: { id: 5, nome: 'Corrida', caloriasMinuto: '10' }
    }])
    const r = await ExerciciosService.listarDia('2026-05-13')
    expect(r).toHaveLength(1)
    expect(r[0].exercicio.caloriasMinuto).toBe(10)
  })
})

describe('criar exercicio', () => {
  const fakeLog = { id: 1, data: new Date(), descricao: 'Corrida', tipo: 'CARDIO', duracao: 30, calorias: 300, observacao: null, exercicioId: null, exercicio: null }

  test('cria log com dados válidos', async () => {
    mockPrisma.exercicioLog.create.mockResolvedValue(fakeLog)
    const r = await ExerciciosService.criar({ data: '2026-05-13', descricao: 'Corrida', tipo: 'CARDIO', duracao: 30, calorias: 300 })
    expect(r.duracao).toBe(30)
  })

  test('lança erro se data ausente', async () => {
    await expect(ExerciciosService.criar({ descricao: 'X', tipo: 'CARDIO', duracao: 30, calorias: 0 }))
      .rejects.toThrow('Data obrigatória')
  })

  test('lança erro se descricao ausente', async () => {
    await expect(ExerciciosService.criar({ data: '2026-05-13', tipo: 'CARDIO', duracao: 30, calorias: 0 }))
      .rejects.toThrow('Descrição obrigatória')
  })

  test('lança erro se duracao zero', async () => {
    await expect(ExerciciosService.criar({ data: '2026-05-13', descricao: 'X', tipo: 'CARDIO', duracao: 0, calorias: 0 }))
      .rejects.toThrow('Duração deve ser maior que zero')
  })

  test('lança erro se calorias negativas', async () => {
    await expect(ExerciciosService.criar({ data: '2026-05-13', descricao: 'X', tipo: 'CARDIO', duracao: 30, calorias: -10 }))
      .rejects.toThrow('Calorias inválidas')
  })
})

describe('remover exercicio', () => {
  test('deleta log', async () => {
    mockPrisma.exercicioLog.delete.mockResolvedValue({})
    await expect(ExerciciosService.remover(1)).resolves.not.toThrow()
  })

  test('lança NotFoundError em P2025', async () => {
    const err = new Error(); err.code = 'P2025'
    mockPrisma.exercicioLog.delete.mockRejectedValue(err)
    await expect(ExerciciosService.remover(999)).rejects.toThrow('não encontrado')
  })
})

// ── ExerciciosCatService ──────────────────────────────────────────────────────

describe('listar catálogo', () => {
  test('retorna exercícios formatados', async () => {
    mockPrisma.catalogoExercicio.findMany.mockResolvedValue([
      { id: 1, nome: 'Corrida', tipo: 'CARDIO', caloriasMinuto: '10.5' }
    ])
    const r = await ExerciciosCatService.listar()
    expect(r[0].caloriasMinuto).toBe(10.5)
  })
})

describe('criar catálogo', () => {
  test('cria exercício', async () => {
    mockPrisma.catalogoExercicio.create.mockResolvedValue(
      { id: 2, nome: 'Natação', tipo: 'CARDIO', caloriasMinuto: '8.5' }
    )
    const r = await ExerciciosCatService.criar({ nome: 'Natação', tipo: 'CARDIO', caloriasMinuto: '8,5' })
    expect(r.caloriasMinuto).toBe(8.5)
  })

  test('lança erro se nome ausente', async () => {
    await expect(ExerciciosCatService.criar({ tipo: 'CARDIO' })).rejects.toThrow('Nome obrigatório')
  })

  test('lança ConflictError em P2002', async () => {
    const err = new Error(); err.code = 'P2002'
    mockPrisma.catalogoExercicio.create.mockRejectedValue(err)
    await expect(ExerciciosCatService.criar({ nome: 'Corrida', tipo: 'CARDIO' })).rejects.toThrow('Já existe')
  })
})

describe('remover catálogo', () => {
  test('deleta exercício', async () => {
    mockPrisma.catalogoExercicio.delete.mockResolvedValue({})
    await expect(ExerciciosCatService.remover(1)).resolves.not.toThrow()
  })

  test('lança ConflictError em P2003 (em uso)', async () => {
    const err = new Error(); err.code = 'P2003'
    mockPrisma.catalogoExercicio.delete.mockRejectedValue(err)
    await expect(ExerciciosCatService.remover(1)).rejects.toThrow('em uso')
  })
})
