/**
 * Testes unitários — sistema.controller.js
 * Cobre: desconectar, reconectar (ações novas de gestão de conexão WhatsApp)
 */

const mockWhatsapp = {
  getStatus:    jest.fn().mockReturnValue('CONECTADO'),
  getQR:        jest.fn().mockReturnValue(null),
  desconectar:  jest.fn().mockResolvedValue(),
  reconectar:   jest.fn().mockResolvedValue()
}

jest.mock('../../../whatsapp/client',       () => mockWhatsapp)
jest.mock('../../../services/sistema.service', () => ({
  getNumeroAutorizado: jest.fn(),
  isAtivo:             jest.fn(),
  getAlertaDias:       jest.fn()
}))

const { desconectar, reconectar } = require('../../../controllers/sistema.controller')

function mockRes() {
  const res = {}
  res.status = jest.fn().mockReturnValue(res)
  res.json   = jest.fn().mockReturnValue(res)
  return res
}

beforeEach(() => jest.clearAllMocks())

// ─── desconectar ─────────────────────────────────────────────────────────────

describe('controller desconectar', () => {
  test('chama WhatsappClient.desconectar() e retorna { ok: true }', async () => {
    const res = mockRes()
    await desconectar({}, res)
    expect(mockWhatsapp.desconectar).toHaveBeenCalledTimes(1)
    expect(res.json).toHaveBeenCalledWith({ ok: true })
  })

  test('retorna 500 em caso de erro', async () => {
    mockWhatsapp.desconectar.mockRejectedValueOnce(new Error('falha'))
    const res = mockRes()
    await desconectar({}, res)
    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({ erro: 'Erro ao desconectar.' })
  })
})

// ─── reconectar ──────────────────────────────────────────────────────────────

describe('controller reconectar', () => {
  test('chama WhatsappClient.reconectar() e retorna { ok: true }', async () => {
    const res = mockRes()
    await reconectar({}, res)
    expect(mockWhatsapp.reconectar).toHaveBeenCalledTimes(1)
    expect(res.json).toHaveBeenCalledWith({ ok: true })
  })

  test('retorna 500 em caso de erro', async () => {
    mockWhatsapp.reconectar.mockRejectedValueOnce(new Error('falha'))
    const res = mockRes()
    await reconectar({}, res)
    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({ erro: 'Erro ao reconectar.' })
  })
})
