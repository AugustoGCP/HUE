/**
 * Testes unitários — whatsapp/commands/saude.js
 */

const mockDashboard  = { resumoDia: jest.fn() }
const mockMedidas    = { ultima: jest.fn(), listar: jest.fn(), criar: jest.fn() }
const mockMetas      = { getAtiva: jest.fn() }
const mockExercicios = { criar: jest.fn() }

jest.mock('../../../services/saude-dashboard.service',  () => mockDashboard)
jest.mock('../../../services/saude-medidas.service',    () => mockMedidas)
jest.mock('../../../services/saude-metas.service',      () => mockMetas)
jest.mock('../../../services/saude-exercicios.service', () => mockExercicios)

const { saudeCmd, pesoCmd, evolucaoCmd, metaCmd, treinoCmd } =
  require('../../../whatsapp/commands/saude')

beforeEach(() => jest.clearAllMocks())

// ── saudeCmd ──────────────────────────────────────────────────────────────────

describe('saudeCmd', () => {
  test('retorna resumo do dia', async () => {
    mockDashboard.resumoDia.mockResolvedValue({
      balanco:       { consumidas: 1800, gastas: 350, liquido: 1450, saldo: 550 },
      caloriasGastas: 350,
      nutrientes:    { calorias: 1800, proteina: 150, carboidrato: 200, gordura: 60 },
      ultimaMedida:  { peso: 80, gordura: 20, massaMagra: 64 },
      refeicoes:     [{ labelTipo: 'Almoço', totais: { calorias: 800 } }],
      exercicios:    [{ descricao: 'Corrida', duracao: 30, calorias: 350 }]
    })
    const r = await saudeCmd()
    expect(r).toContain('Saúde')
    expect(r).toContain('1800')
    expect(r).toContain('350')
    expect(r).toContain('Almoço')
    expect(r).toContain('Corrida')
  })
})

// ── pesoCmd ───────────────────────────────────────────────────────────────────

describe('pesoCmd', () => {
  test('sem args: retorna última medida', async () => {
    mockMedidas.ultima.mockResolvedValue({
      peso: 80, gordura: 20, massaMagra: 64, cintura: 82,
      data: new Date('2026-05-13')
    })
    const r = await pesoCmd([])
    expect(r).toContain('80')
    expect(r).toContain('20')
  })

  test('sem args e sem medida: retorna mensagem adequada', async () => {
    mockMedidas.ultima.mockResolvedValue(null)
    const r = await pesoCmd([])
    expect(r).toContain('Nenhuma medida')
  })

  test('com peso válido: registra medida', async () => {
    mockMedidas.criar.mockResolvedValue({ peso: 78.5, gordura: null, massaMagra: null, data: new Date() })
    const r = await pesoCmd(['78,5'])
    expect(r).toContain('registrada')
    expect(mockMedidas.criar).toHaveBeenCalledTimes(1)
  })

  test('com peso e gordura: registra com gordura', async () => {
    mockMedidas.criar.mockResolvedValue({ peso: 78.5, gordura: 18.5, massaMagra: 64, data: new Date() })
    const r = await pesoCmd(['78,5', '18,5'])
    expect(r).toContain('registrada')
  })

  test('peso inválido: retorna aviso', async () => {
    const r = await pesoCmd(['abc'])
    expect(r).toContain('inválido')
  })

  test('peso zero: retorna aviso', async () => {
    const r = await pesoCmd(['0'])
    expect(r).toContain('inválido')
  })
})

// ── evolucaoCmd ───────────────────────────────────────────────────────────────

describe('evolucaoCmd', () => {
  test('retorna últimas 5 medidas', async () => {
    const medidas = Array.from({ length: 7 }, (_, i) => ({
      peso: 80 - i, gordura: 20, massaMagra: 64,
      data: new Date(2026, 4, i + 1)
    }))
    mockMedidas.listar.mockResolvedValue(medidas)
    const r = await evolucaoCmd()
    expect(r).toContain('Evolução')
    // Deve mostrar só as 5 primeiras
    const linhas = r.split('\n').filter(l => l.startsWith('•'))
    expect(linhas).toHaveLength(5)
  })

  test('sem medidas: retorna mensagem adequada', async () => {
    mockMedidas.listar.mockResolvedValue([])
    const r = await evolucaoCmd()
    expect(r).toContain('Nenhuma medida')
  })
})

// ── metaCmd ───────────────────────────────────────────────────────────────────

describe('metaCmd', () => {
  test('sem meta: retorna mensagem adequada', async () => {
    mockMetas.getAtiva.mockResolvedValue(null)
    const r = await metaCmd()
    expect(r).toContain('Nenhuma meta')
  })

  test('com meta: exibe dados e progresso', async () => {
    mockMetas.getAtiva.mockResolvedValue({
      id: 1, descricao: 'Definição', pesoAlvo: 75, gorduraAlvo: 15,
      massaMagraAlvo: 65, caloriasAlvo: 2000,
      dataInicio: new Date('2026-01-01'), dataAlvo: null
    })
    mockMedidas.ultima.mockResolvedValue({ peso: 80, gordura: 20, massaMagra: 64 })
    const r = await metaCmd()
    expect(r).toContain('Meta Ativa')
    expect(r).toContain('75')
    expect(r).toContain('2000')
    expect(r).toContain('Faltam')
  })
})

// ── treinoCmd ─────────────────────────────────────────────────────────────────

describe('treinoCmd', () => {
  test('registra treino com args válidos', async () => {
    mockExercicios.criar.mockResolvedValue({ descricao: 'Corrida', duracao: 30, calorias: 300 })
    const r = await treinoCmd(['Corrida', '30', '300'])
    expect(r).toContain('registrado')
    expect(mockExercicios.criar).toHaveBeenCalledTimes(1)
  })

  test('args insuficientes: retorna aviso', async () => {
    const r = await treinoCmd(['Corrida', '30'])
    expect(r).toContain('Uso:')
  })

  test('duração inválida: retorna aviso', async () => {
    const r = await treinoCmd(['Corrida', 'abc', '300'])
    expect(r).toContain('Duração inválida')
  })

  test('descrição vazia: retorna aviso', async () => {
    const r = await treinoCmd(['30', '300'])
    expect(r).toContain('Uso:')
  })

  test('service lança erro: retorna mensagem de erro', async () => {
    mockExercicios.criar.mockRejectedValue(new Error('Data inválida.'))
    const r = await treinoCmd(['Corrida', '30', '300'])
    expect(r).toContain('Erro')
  })
})
