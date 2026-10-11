/**
 * Testes unitários — saude-dashboard.service.js
 */

const mockMedidas    = { ultima: jest.fn(), ultimas30Dias: jest.fn() }
const mockMetas      = { getAtiva: jest.fn() }
const mockRefeicoes  = { listarDia: jest.fn(), calcNutrientesDia: jest.fn() }
const mockExercicios = { listarDia: jest.fn(), calcGastoDia: jest.fn() }

jest.mock('../../../services/saude-medidas.service',    () => mockMedidas)
jest.mock('../../../services/saude-metas.service',      () => mockMetas)
jest.mock('../../../services/saude-refeicoes.service',  () => mockRefeicoes)
jest.mock('../../../services/saude-exercicios.service', () => mockExercicios)

const { resumoDia } = require('../../../services/saude-dashboard.service')

beforeEach(() => jest.clearAllMocks())

describe('resumoDia', () => {
  function setupDefaults() {
    mockMedidas.ultima.mockResolvedValue({ peso: 80, gordura: 20, massaMagra: 64 })
    mockMetas.getAtiva.mockResolvedValue({ id: 1, caloriasAlvo: 2000 })
    mockRefeicoes.listarDia.mockResolvedValue([])
    mockRefeicoes.calcNutrientesDia.mockReturnValue({ calorias: 1800, proteina: 150, carboidrato: 200, gordura: 60 })
    mockExercicios.listarDia.mockResolvedValue([])
    mockExercicios.calcGastoDia.mockReturnValue(350)
  }

  test('retorna estrutura completa', async () => {
    setupDefaults()
    const r = await resumoDia('2026-05-13')
    expect(r).toHaveProperty('data', '2026-05-13')
    expect(r).toHaveProperty('ultimaMedida')
    expect(r).toHaveProperty('metaAtiva')
    expect(r).toHaveProperty('refeicoes')
    expect(r).toHaveProperty('exercicios')
    expect(r).toHaveProperty('nutrientes')
    expect(r).toHaveProperty('caloriasGastas')
    expect(r).toHaveProperty('balanco')
  })

  test('calcula balanço com meta', async () => {
    setupDefaults()
    const r = await resumoDia('2026-05-13')
    // consumidas=1800, gastas=350, liquido=1450, alvo=2000, saldo=2000-1800+350=550
    expect(r.balanco.consumidas).toBe(1800)
    expect(r.balanco.gastas).toBe(350)
    expect(r.balanco.liquido).toBe(1450)
    expect(r.balanco.saldo).toBe(550)
    expect(r.balanco.alvo).toBe(2000)
  })

  test('balanço saldo null sem meta calórica', async () => {
    mockMedidas.ultima.mockResolvedValue(null)
    mockMetas.getAtiva.mockResolvedValue({ id: 1, caloriasAlvo: null })
    mockRefeicoes.listarDia.mockResolvedValue([])
    mockRefeicoes.calcNutrientesDia.mockReturnValue({ calorias: 500, proteina: 50, carboidrato: 60, gordura: 20 })
    mockExercicios.listarDia.mockResolvedValue([])
    mockExercicios.calcGastoDia.mockReturnValue(100)

    const r = await resumoDia('2026-05-13')
    expect(r.balanco.saldo).toBeNull()
    expect(r.balanco.alvo).toBeNull()
    expect(r.balanco.liquido).toBe(400)
  })

  test('balanço saldo null sem meta', async () => {
    mockMedidas.ultima.mockResolvedValue(null)
    mockMetas.getAtiva.mockResolvedValue(null)
    mockRefeicoes.listarDia.mockResolvedValue([])
    mockRefeicoes.calcNutrientesDia.mockReturnValue({ calorias: 0, proteina: 0, carboidrato: 0, gordura: 0 })
    mockExercicios.listarDia.mockResolvedValue([])
    mockExercicios.calcGastoDia.mockReturnValue(0)

    const r = await resumoDia('2026-05-13')
    expect(r.balanco.saldo).toBeNull()
    expect(r.ultimaMedida).toBeNull()
    expect(r.metaAtiva).toBeNull()
  })

  test('usa data de hoje se não informada', async () => {
    setupDefaults()
    const r = await resumoDia()
    const hoje = new Date().toISOString().slice(0, 10)
    expect(r.data).toBe(hoje)
  })

  test('chama todos os services', async () => {
    setupDefaults()
    await resumoDia('2026-05-13')
    expect(mockMedidas.ultima).toHaveBeenCalledTimes(1)
    expect(mockMetas.getAtiva).toHaveBeenCalledTimes(1)
    expect(mockRefeicoes.listarDia).toHaveBeenCalledWith('2026-05-13')
    expect(mockExercicios.listarDia).toHaveBeenCalledWith('2026-05-13')
  })
})
