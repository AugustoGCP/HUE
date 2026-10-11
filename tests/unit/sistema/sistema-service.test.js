/**
 * Testes unitários — sistema.service.js
 *
 * Cobre:
 *  1. getConfig / setConfig — upsert genérico
 *  2. getNumeroAutorizado / setNumeroAutorizado — limpeza e validação do número
 *  3. isAtivo / setAtivo — toggle de ativação do bot
 *  4. getAlertaDias / setAlertaDias — dias de antecedência do alerta
 */

const mockPrisma = {
  configSistema: {
    findUnique: jest.fn(),
    upsert:     jest.fn()
  }
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const {
  getConfig, setConfig,
  getNumeroAutorizado, setNumeroAutorizado,
  isAtivo, setAtivo,
  getAlertaDias, setAlertaDias
} = require('../../../services/sistema.service')

const { ValidationError } = require('../../../lib/errors')

// ─── getConfig / setConfig ────────────────────────────────────────────────────

describe('getConfig', () => {
  test('retorna valor quando a chave existe', async () => {
    mockPrisma.configSistema.findUnique.mockResolvedValue({ chave: 'foo', valor: 'bar' })
    expect(await getConfig('foo')).toBe('bar')
  })

  test('retorna null quando a chave não existe', async () => {
    mockPrisma.configSistema.findUnique.mockResolvedValue(null)
    expect(await getConfig('foo')).toBeNull()
  })
})

describe('setConfig', () => {
  test('chama upsert com os parâmetros corretos', async () => {
    mockPrisma.configSistema.upsert.mockResolvedValue({})
    await setConfig('chave_x', 'valor_x')
    expect(mockPrisma.configSistema.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where:  { chave: 'chave_x' },
      create: { chave: 'chave_x', valor: 'valor_x' },
      update: { valor: 'valor_x' }
    }))
  })

  test('converte valor numérico para string', async () => {
    mockPrisma.configSistema.upsert.mockResolvedValue({})
    await setConfig('dias', 3)
    expect(mockPrisma.configSistema.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ valor: '3' })
    }))
  })
})

// ─── getNumeroAutorizado / setNumeroAutorizado ────────────────────────────────

describe('getNumeroAutorizado', () => {
  test('retorna o número salvo', async () => {
    mockPrisma.configSistema.findUnique.mockResolvedValue({ chave: 'whatsapp_numero', valor: '5511999999999' })
    expect(await getNumeroAutorizado()).toBe('5511999999999')
  })

  test('retorna null quando não configurado', async () => {
    mockPrisma.configSistema.findUnique.mockResolvedValue(null)
    expect(await getNumeroAutorizado()).toBeNull()
  })
})

describe('setNumeroAutorizado', () => {
  beforeEach(() => mockPrisma.configSistema.upsert.mockResolvedValue({}))

  test('salva número removendo +, espaços e hífens', async () => {
    await setNumeroAutorizado('+55 (11) 99999-9999')
    expect(mockPrisma.configSistema.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ valor: '5511999999999' })
    }))
  })

  test('ValidationError — número vazio', async () => {
    await expect(setNumeroAutorizado('')).rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — número muito curto (< 10 dígitos)', async () => {
    await expect(setNumeroAutorizado('123456789')).rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — número muito longo (> 15 dígitos)', async () => {
    await expect(setNumeroAutorizado('1234567890123456')).rejects.toBeInstanceOf(ValidationError)
  })

  test('aceita número sem formatação', async () => {
    await setNumeroAutorizado('5511999999999')
    expect(mockPrisma.configSistema.upsert).toHaveBeenCalled()
  })
})

// ─── isAtivo / setAtivo ───────────────────────────────────────────────────────

describe('isAtivo', () => {
  test('retorna true quando valor é "true"', async () => {
    mockPrisma.configSistema.findUnique.mockResolvedValue({ valor: 'true' })
    expect(await isAtivo()).toBe(true)
  })

  test('retorna false quando valor é "false"', async () => {
    mockPrisma.configSistema.findUnique.mockResolvedValue({ valor: 'false' })
    expect(await isAtivo()).toBe(false)
  })

  test('retorna false quando chave não existe', async () => {
    mockPrisma.configSistema.findUnique.mockResolvedValue(null)
    expect(await isAtivo()).toBe(false)
  })
})

describe('setAtivo', () => {
  beforeEach(() => mockPrisma.configSistema.upsert.mockResolvedValue({}))

  test('salva "true" quando ativo=true', async () => {
    await setAtivo(true)
    expect(mockPrisma.configSistema.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ valor: 'true' })
    }))
  })

  test('salva "false" quando ativo=false', async () => {
    await setAtivo(false)
    expect(mockPrisma.configSistema.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ valor: 'false' })
    }))
  })
})

// ─── getAlertaDias / setAlertaDias ────────────────────────────────────────────

describe('getAlertaDias', () => {
  test('retorna valor numérico quando configurado', async () => {
    mockPrisma.configSistema.findUnique.mockResolvedValue({ valor: '5' })
    expect(await getAlertaDias()).toBe(5)
  })

  test('retorna 3 (padrão) quando não configurado', async () => {
    mockPrisma.configSistema.findUnique.mockResolvedValue(null)
    expect(await getAlertaDias()).toBe(3)
  })
})

describe('setAlertaDias', () => {
  beforeEach(() => mockPrisma.configSistema.upsert.mockResolvedValue({}))

  test('salva valor numérico como string', async () => {
    await setAlertaDias(5)
    expect(mockPrisma.configSistema.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ valor: '5' })
    }))
  })

  test('aceita "0" (alertar só no dia do vencimento)', async () => {
    await setAlertaDias(0)
    expect(mockPrisma.configSistema.upsert).toHaveBeenCalled()
  })

  test('ValidationError — valor negativo', async () => {
    await expect(setAlertaDias(-1)).rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — valor acima de 30', async () => {
    await expect(setAlertaDias(31)).rejects.toBeInstanceOf(ValidationError)
  })

  test('ValidationError — valor não numérico', async () => {
    await expect(setAlertaDias('abc')).rejects.toBeInstanceOf(ValidationError)
  })
})
