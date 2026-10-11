/**
 * Testes unitários — saude-medidas.service.js
 */

const mockPrisma = {
  medidaCorporal: {
    findMany:  jest.fn(),
    findFirst: jest.fn(),
    create:    jest.fn(),
    update:    jest.fn(),
    delete:    jest.fn()
  }
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const {
  listar, ultima, criar, atualizar, remover, ultimas30Dias,
  calcMassaMagra, calcIMC, calcGorduraNavy, labelIMC
} = require('../../../services/saude-medidas.service')

beforeEach(() => jest.clearAllMocks())

// ── calcMassaMagra ────────────────────────────────────────────────────────────

describe('calcMassaMagra', () => {
  test('calcula corretamente', () => {
    expect(calcMassaMagra(80, 20)).toBe(64)
  })
  test('retorna null se peso ausente', () => {
    expect(calcMassaMagra(null, 20)).toBeNull()
  })
  test('retorna null se gordura ausente', () => {
    expect(calcMassaMagra(80, null)).toBeNull()
  })
})

// ── calcIMC ───────────────────────────────────────────────────────────────────

describe('calcIMC', () => {
  test('calcula IMC corretamente', () => {
    // 80 / (1.75)² = 26.12
    expect(calcIMC(80, 175)).toBeCloseTo(26.12, 1)
  })
  test('retorna null se peso ausente', () => {
    expect(calcIMC(null, 175)).toBeNull()
  })
  test('retorna null se altura ausente', () => {
    expect(calcIMC(80, null)).toBeNull()
  })
  test('retorna null se altura zero', () => {
    expect(calcIMC(80, 0)).toBeNull()
  })
})

// ── labelIMC ──────────────────────────────────────────────────────────────────

describe('labelIMC', () => {
  test('abaixo do peso', () => expect(labelIMC(17)).toBe('Abaixo do peso'))
  test('peso normal',   () => expect(labelIMC(22)).toBe('Peso normal'))
  test('sobrepeso',     () => expect(labelIMC(27)).toBe('Sobrepeso'))
  test('obesidade I',   () => expect(labelIMC(31)).toBe('Obesidade I'))
  test('retorna null se imc null', () => expect(labelIMC(null)).toBeNull())
})

// ── calcGorduraNavy ───────────────────────────────────────────────────────────

describe('calcGorduraNavy', () => {
  test('calcula estimativa para homens', () => {
    // cintura=80, pescoco=37, altura=175
    const g = calcGorduraNavy(80, 37, 175)
    expect(g).toBeGreaterThan(0)
    expect(g).toBeLessThan(40)
  })
  test('retorna null se cintura <= pescoco', () => {
    expect(calcGorduraNavy(37, 37, 175)).toBeNull()
  })
  test('retorna null se campos ausentes', () => {
    expect(calcGorduraNavy(null, 37, 175)).toBeNull()
    expect(calcGorduraNavy(80, null, 175)).toBeNull()
    expect(calcGorduraNavy(80, 37, null)).toBeNull()
  })
})

// ── _fmt / campos derivados ───────────────────────────────────────────────────

describe('listar — campos derivados', () => {
  test('calcula imc, massaMagra e labelIMC ao formatar', async () => {
    mockPrisma.medidaCorporal.findMany.mockResolvedValue([{
      id: 1, data: new Date('2026-01-10'),
      peso: '80', altura: '175', gordura: '20',
      cintura: '82', pescoco: '37', peito: null, coxa: null,
      bracoRelaxado: null, bracoContraido: null, observacao: null
    }])
    const r = await listar()
    expect(r[0].imc).toBeCloseTo(26.12, 1)
    expect(r[0].labelIMC).toBe('Sobrepeso')
    expect(r[0].massaMagra).toBeCloseTo(64, 0)
    expect(r[0].gorduraNavy).toBeNull() // gordura foi informada diretamente
  })

  test('calcula gorduraNavy quando gordura não é informada', async () => {
    mockPrisma.medidaCorporal.findMany.mockResolvedValue([{
      id: 2, data: new Date(), peso: '80', altura: '175', gordura: null,
      cintura: '82', pescoco: '37', peito: null, coxa: null,
      bracoRelaxado: null, bracoContraido: null, observacao: null
    }])
    const r = await listar()
    expect(r[0].gorduraNavy).not.toBeNull()
    expect(r[0].gordura).toBeNull()
  })

  test('retorna lista vazia', async () => {
    mockPrisma.medidaCorporal.findMany.mockResolvedValue([])
    expect(await listar()).toEqual([])
  })
})

// ── criar ─────────────────────────────────────────────────────────────────────

describe('criar', () => {
  const fakeDb = {
    id: 3, data: new Date(), peso: '80', altura: '175', gordura: '20',
    cintura: '80', pescoco: '37', peito: '100', coxa: '55',
    bracoRelaxado: '35', bracoContraido: '38', observacao: null
  }

  test('cria medida com todos os campos', async () => {
    mockPrisma.medidaCorporal.create.mockResolvedValue(fakeDb)
    const m = await criar({
      data: '2026-05-13', peso: '80', altura: '175', gordura: '20',
      cintura: '80', pescoco: '37', peito: '100', coxa: '55',
      bracoRelaxado: '35', bracoContraido: '38'
    })
    expect(m.peso).toBe(80)
    expect(m.altura).toBe(175)
    expect(mockPrisma.medidaCorporal.create).toHaveBeenCalledTimes(1)
    const callData = mockPrisma.medidaCorporal.create.mock.calls[0][0].data
    expect(callData.pescoco).toBe(37)
    expect(callData.bracoContraido).toBe(38)
  })

  test('lança erro se data ausente', async () => {
    await expect(criar({ peso: '80' })).rejects.toThrow('Data obrigatória')
  })

  test('lança erro se peso ausente', async () => {
    await expect(criar({ data: '2026-05-13' })).rejects.toThrow('Peso obrigatório')
  })

  test('lança erro se altura inválida', async () => {
    await expect(criar({ data: '2026-05-13', peso: '80', altura: '400' })).rejects.toThrow('Altura deve estar entre')
  })

  test('lança erro se gordura fora do intervalo', async () => {
    await expect(criar({ data: '2026-05-13', peso: '80', gordura: '120' })).rejects.toThrow('entre 0 e 100')
  })

  test('aceita medida sem campos opcionais', async () => {
    mockPrisma.medidaCorporal.create.mockResolvedValue({ ...fakeDb, altura: null, gordura: null, cintura: null })
    const m = await criar({ data: '2026-05-13', peso: '80' })
    expect(m.peso).toBe(80)
    expect(m.altura).toBeNull()
  })
})

// ── atualizar ─────────────────────────────────────────────────────────────────

describe('atualizar', () => {
  test('atualiza medida com novos campos', async () => {
    mockPrisma.medidaCorporal.update.mockResolvedValue({
      id: 1, data: new Date(), peso: '79', altura: '175', gordura: null,
      cintura: '78', pescoco: '36', peito: null, coxa: null,
      bracoRelaxado: null, bracoContraido: null, observacao: null
    })
    const m = await atualizar(1, { peso: '79', altura: '175', cintura: '78', pescoco: '36' })
    expect(m.peso).toBe(79)
    expect(m.pescoco).toBe(36)
  })

  test('lança NotFoundError em P2025', async () => {
    const err = new Error(); err.code = 'P2025'
    mockPrisma.medidaCorporal.update.mockRejectedValue(err)
    await expect(atualizar(999, { peso: '79' })).rejects.toThrow('Medida não encontrada')
  })
})

// ── remover ───────────────────────────────────────────────────────────────────

describe('remover', () => {
  test('deleta medida', async () => {
    mockPrisma.medidaCorporal.delete.mockResolvedValue({})
    await expect(remover(1)).resolves.not.toThrow()
  })

  test('lança NotFoundError em P2025', async () => {
    const err = new Error(); err.code = 'P2025'
    mockPrisma.medidaCorporal.delete.mockRejectedValue(err)
    await expect(remover(999)).rejects.toThrow('Medida não encontrada')
  })
})
