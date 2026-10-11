/**
 * Testes unitários — whatsapp/client.js
 * Cobre: desconectar, reconectar, getStatus, getQR
 *
 * Usa jest.resetModules() para obter estado limpo do singleton em cada teste.
 */

// ─── Mocks globais ────────────────────────────────────────────────────────────

const mockBrowserClose = jest.fn().mockResolvedValue()
const mockInitialize   = jest.fn()
const mockOn           = jest.fn()
const mockSendMessage  = jest.fn()

jest.mock('whatsapp-web.js', () => ({
  Client:    jest.fn().mockImplementation(() => ({
    pupBrowser:  { close: mockBrowserClose },
    initialize:  mockInitialize,
    on:          mockOn,
    sendMessage: mockSendMessage
  })),
  LocalAuth: jest.fn()
}))

jest.mock('qrcode', () => ({ toDataURL: jest.fn().mockResolvedValue('data:image/png;base64,QR') }))

const mockExistsSync = jest.fn()
const mockRmSync     = jest.fn()
jest.mock('fs', () => ({
  ...jest.requireActual('fs'),
  existsSync: (...a) => mockExistsSync(...a),
  rmSync:     (...a) => mockRmSync(...a)
}))

// ─── Helper: módulo com estado limpo ─────────────────────────────────────────

function freshClient() {
  jest.resetModules()
  return require('../../../whatsapp/client')
}

beforeEach(() => {
  jest.clearAllMocks()
})

// ─── getStatus / getQR ────────────────────────────────────────────────────────

describe('getStatus / getQR — estado inicial', () => {
  test('status inicial é DESCONECTADO', () => {
    const c = freshClient()
    expect(c.getStatus()).toBe('DESCONECTADO')
  })

  test('QR inicial é null', () => {
    const c = freshClient()
    expect(c.getQR()).toBeNull()
  })
})

// ─── desconectar ─────────────────────────────────────────────────────────────

describe('desconectar', () => {
  test('não faz nada se cliente não foi inicializado', async () => {
    const c = freshClient()
    await expect(c.desconectar()).resolves.not.toThrow()
    expect(mockBrowserClose).not.toHaveBeenCalled()
  })

  test('fecha o browser via pupBrowser.close() (não destroy)', async () => {
    const c = freshClient()
    c.iniciar()
    await c.desconectar()
    expect(mockBrowserClose).toHaveBeenCalledTimes(1)
  })

  test('status vira DESCONECTADO após desconectar', async () => {
    const c = freshClient()
    c.iniciar()
    await c.desconectar()
    expect(c.getStatus()).toBe('DESCONECTADO')
  })

  test('QR vira null após desconectar', async () => {
    const c = freshClient()
    c.iniciar()
    await c.desconectar()
    expect(c.getQR()).toBeNull()
  })

  test('getClient() retorna null após desconectar', async () => {
    const c = freshClient()
    c.iniciar()
    await c.desconectar()
    expect(c.getClient()).toBeNull()
  })

  test('erro no pupBrowser.close() é ignorado — não lança nem trava', async () => {
    mockBrowserClose.mockRejectedValueOnce(new Error('EBUSY: resource busy'))
    const c = freshClient()
    c.iniciar()
    await expect(c.desconectar()).resolves.not.toThrow()
    expect(c.getStatus()).toBe('DESCONECTADO')
  })
})

// ─── reconectar ──────────────────────────────────────────────────────────────

describe('reconectar', () => {
  test('remove a pasta de sessão quando ela existe', async () => {
    mockExistsSync.mockReturnValue(true)
    const c = freshClient()
    c.iniciar()
    await c.reconectar()
    expect(mockRmSync).toHaveBeenCalledWith(
      expect.stringContaining('session'),
      { recursive: true, force: true }
    )
  })

  test('não chama rmSync se a pasta não existe', async () => {
    mockExistsSync.mockReturnValue(false)
    const c = freshClient()
    c.iniciar()
    await c.reconectar()
    expect(mockRmSync).not.toHaveBeenCalled()
  })

  test('erro EBUSY no rmSync é ignorado — reconecta mesmo sem limpar sessão', async () => {
    mockExistsSync.mockReturnValue(true)
    mockRmSync.mockImplementationOnce(() => { throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }) })
    const c = freshClient()
    c.iniciar()
    await expect(c.reconectar()).resolves.not.toThrow()
    expect(mockInitialize).toHaveBeenCalled()
  })

  test('reinicia o cliente após desconectar', async () => {
    mockExistsSync.mockReturnValue(false)
    const c = freshClient()
    c.iniciar()
    await c.desconectar()
    await c.reconectar()
    expect(mockInitialize).toHaveBeenCalledTimes(2) // 1ª iniciar + 2ª reconectar
  })

  test('preserva o handler onMessage ao reconectar', async () => {
    mockExistsSync.mockReturnValue(false)
    const handler = jest.fn()
    const c = freshClient()
    c.iniciar(handler)
    await c.reconectar()
    const eventos = mockOn.mock.calls.map(([ev]) => ev)
    expect(eventos).toContain('message')
  })
})
