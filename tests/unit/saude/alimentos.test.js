/**
 * Testes unitários — saude-alimentos.service.js
 */

const mockPrisma = {
  alimento: {
    findMany:   jest.fn(),
    findUnique: jest.fn(),
    create:     jest.fn(),
    update:     jest.fn(),
    delete:     jest.fn()
  }
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const { listar, buscar, criar, atualizar, remover } =
  require('../../../services/saude-alimentos.service')

beforeEach(() => jest.clearAllMocks())

const BASE = {
  id: 1, nome: 'Frango', calorias: '165', proteina: '31', carboidrato: '0', gordura: '3.6',
  acucar: null, gorduraSat: null, gorduraTrans: null, fibra: null,
  sodio: null, calcio: null, ferro: null, potassio: null, magnesio: null, zinco: null,
  vitaminaA: null, vitaminaC: null, vitaminaD: null, vitaminaE: null, vitaminaB6: null, vitaminaB12: null, folato: null
}

// ── listar ────────────────────────────────────────────────────────────────────

describe('listar', () => {
  test('retorna alimentos formatados', async () => {
    mockPrisma.alimento.findMany.mockResolvedValue([BASE])
    const r = await listar()
    expect(r).toHaveLength(1)
    expect(r[0].calorias).toBe(165)
    expect(r[0].proteina).toBe(31)
  })

  test('converte campos opcionais null', async () => {
    mockPrisma.alimento.findMany.mockResolvedValue([BASE])
    const r = await listar()
    expect(r[0].acucar).toBeNull()
  })
})

// ── buscar ────────────────────────────────────────────────────────────────────

describe('buscar', () => {
  test('chama findMany com contains/insensitive', async () => {
    mockPrisma.alimento.findMany.mockResolvedValue([BASE])
    await buscar('frang')
    expect(mockPrisma.alimento.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { nome: { contains: 'frang', mode: 'insensitive' } } })
    )
  })
})

// ── criar ─────────────────────────────────────────────────────────────────────

describe('criar', () => {
  test('cria alimento com dados obrigatórios', async () => {
    mockPrisma.alimento.create.mockResolvedValue(BASE)
    const r = await criar({ nome: 'Frango', calorias: 165, proteina: 31, carboidrato: 0, gordura: 3.6 })
    expect(r.calorias).toBe(165)
  })

  test('lança erro se nome ausente', async () => {
    await expect(criar({ calorias: 165, proteina: 31, carboidrato: 0, gordura: 3.6 })).rejects.toThrow('Nome obrigatório')
  })

  test('lança erro se caloria ausente', async () => {
    await expect(criar({ nome: 'X', proteina: 31, carboidrato: 0, gordura: 3.6 })).rejects.toThrow('calorias é obrigatório')
  })

  test('lança erro se valor nutriente inválido', async () => {
    await expect(criar({ nome: 'X', calorias: -5, proteina: 31, carboidrato: 0, gordura: 3.6 })).rejects.toThrow('valor inválido')
  })

  test('lança ConflictError em P2002', async () => {
    const err = new Error(); err.code = 'P2002'
    mockPrisma.alimento.create.mockRejectedValue(err)
    await expect(criar({ nome: 'Frango', calorias: 165, proteina: 31, carboidrato: 0, gordura: 3.6 })).rejects.toThrow('Já existe')
  })
})

// ── atualizar ─────────────────────────────────────────────────────────────────

describe('atualizar', () => {
  test('atualiza alimento', async () => {
    mockPrisma.alimento.update.mockResolvedValue({ ...BASE, calorias: '170' })
    const r = await atualizar(1, { nome: 'Frango Grelhado', calorias: 170, proteina: 31, carboidrato: 0, gordura: 3.6 })
    expect(r.calorias).toBe(170)
  })

  test('lança NotFoundError em P2025', async () => {
    const err = new Error(); err.code = 'P2025'
    mockPrisma.alimento.update.mockRejectedValue(err)
    await expect(atualizar(999, { nome: 'X', calorias: 100, proteina: 10, carboidrato: 0, gordura: 1 })).rejects.toThrow('não encontrado')
  })
})

// ── remover ───────────────────────────────────────────────────────────────────

describe('remover', () => {
  test('deleta alimento', async () => {
    mockPrisma.alimento.delete.mockResolvedValue({})
    await expect(remover(1)).resolves.not.toThrow()
  })

  test('lança ConflictError em P2003 (em uso)', async () => {
    const err = new Error(); err.code = 'P2003'
    mockPrisma.alimento.delete.mockRejectedValue(err)
    await expect(remover(1)).rejects.toThrow('em uso')
  })
})
