/**
 * Testes unitários — WhatsApp commands
 *
 * Cobre:
 *  1. handleMessage — roteamento de comandos e filtragem por número autorizado
 *  2. Confirmação pendente (!gasto) — fluxo SIM / NÃO / mensagem inválida
 *  3. Comando desconhecido — responde com mensagem de ajuda
 *  4. Bot desativado — ignora mensagens
 *  5. Número não autorizado — ignora mensagens
 *  6. ajudaCmd — retorna string com todos os comandos
 *  7. Novos comandos: !despenca, !lista, !compra
 *  8. compraEmAndamento — fluxo multi-step delegado ao handleCompraState
 */

// ─── Mocks de serviços ────────────────────────────────────────────────────────

const mockSistemaService = {
  getNumeroAutorizado: jest.fn(),
  isAtivo:             jest.fn()
}
jest.mock('../../../services/sistema.service', () => mockSistemaService)

const mockResumoCmdResult   = 'resumo_ok'
const mockSaldoCmdResult    = 'saldo_ok'
const mockCartoesCmdResult  = 'cartoes_ok'
const mockFixasCmdResult    = 'fixas_ok'
const mockAjudaCmdResult    = 'ajuda_ok'
const mockDespencaCmdResult = 'despenca_ok'
const mockListaCmdResult    = 'lista_ok'

jest.mock('../../../whatsapp/commands/resumo',  () => jest.fn().mockResolvedValue(mockResumoCmdResult))
jest.mock('../../../whatsapp/commands/saldo',   () => jest.fn().mockResolvedValue(mockSaldoCmdResult))
jest.mock('../../../whatsapp/commands/cartoes', () => jest.fn().mockResolvedValue(mockCartoesCmdResult))
jest.mock('../../../whatsapp/commands/fixas',   () => jest.fn().mockResolvedValue(mockFixasCmdResult))
jest.mock('../../../whatsapp/commands/gasto',   () => jest.fn())
jest.mock('../../../whatsapp/commands/ajuda',   () => jest.fn().mockReturnValue(mockAjudaCmdResult))
jest.mock('../../../whatsapp/commands/despenca', () => ({
  despencaCmd: jest.fn().mockResolvedValue(mockDespencaCmdResult),
  listaCmd:    jest.fn().mockResolvedValue(mockListaCmdResult)
}))
const mockIniciarCompra      = jest.fn()
const mockHandleCompraState  = jest.fn()
jest.mock('../../../whatsapp/commands/compra', () => ({
  iniciarCompra:      mockIniciarCompra,
  handleCompraState:  mockHandleCompraState
}))

const { handleMessage, pendingConfirmation, compraEmAndamento } = require('../../../whatsapp/commands/index')

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeMsg(body, from = '5511999999999') {
  return {
    body,
    from: `${from}@c.us`,
    reply: jest.fn().mockResolvedValue(undefined)
  }
}

const NUMERO = '5511999999999'

beforeEach(() => {
  jest.clearAllMocks()
  pendingConfirmation.clear()
  compraEmAndamento.clear()
  mockSistemaService.getNumeroAutorizado.mockResolvedValue(NUMERO)
  mockSistemaService.isAtivo.mockResolvedValue(true)
})

// ─── Filtragem ────────────────────────────────────────────────────────────────

describe('filtragem de mensagens', () => {
  test('ignora mensagem quando número autorizado não está configurado', async () => {
    mockSistemaService.getNumeroAutorizado.mockResolvedValue(null)
    const msg = makeMsg('!saldo')
    await handleMessage(msg)
    expect(msg.reply).not.toHaveBeenCalled()
  })

  test('ignora mensagem quando bot está desativado', async () => {
    mockSistemaService.isAtivo.mockResolvedValue(false)
    const msg = makeMsg('!saldo')
    await handleMessage(msg)
    expect(msg.reply).not.toHaveBeenCalled()
  })

  test('ignora mensagem de número não autorizado', async () => {
    const msg = makeMsg('!saldo', '5511000000000')
    await handleMessage(msg)
    expect(msg.reply).not.toHaveBeenCalled()
  })

  test('ignora mensagem que não começa com !', async () => {
    const msg = makeMsg('Olá, tudo bem?')
    await handleMessage(msg)
    expect(msg.reply).not.toHaveBeenCalled()
  })
})

// ─── Roteamento de comandos ───────────────────────────────────────────────────

describe('roteamento de comandos', () => {
  test('!resumo chama resumoCmd e responde com o resultado', async () => {
    const msg = makeMsg('!resumo')
    await handleMessage(msg)
    expect(msg.reply).toHaveBeenCalledWith(mockResumoCmdResult)
  })

  test('!resumo Nubank passa args para resumoCmd', async () => {
    const resumoCmd = require('../../../whatsapp/commands/resumo')
    const msg = makeMsg('!resumo Nubank')
    await handleMessage(msg)
    expect(resumoCmd).toHaveBeenCalledWith(['Nubank'])
  })

  test('!saldo chama saldoCmd e responde', async () => {
    const msg = makeMsg('!saldo')
    await handleMessage(msg)
    expect(msg.reply).toHaveBeenCalledWith(mockSaldoCmdResult)
  })

  test('!cartoes chama cartoesCmd e responde', async () => {
    const msg = makeMsg('!cartoes')
    await handleMessage(msg)
    expect(msg.reply).toHaveBeenCalledWith(mockCartoesCmdResult)
  })

  test('!fixas chama fixasCmd e responde', async () => {
    const msg = makeMsg('!fixas')
    await handleMessage(msg)
    expect(msg.reply).toHaveBeenCalledWith(mockFixasCmdResult)
  })

  test('!ajuda responde com lista de comandos', async () => {
    const msg = makeMsg('!ajuda')
    await handleMessage(msg)
    expect(msg.reply).toHaveBeenCalledWith(mockAjudaCmdResult)
  })

  test('!despenca chama despencaCmd e responde', async () => {
    const msg = makeMsg('!despenca')
    await handleMessage(msg)
    expect(msg.reply).toHaveBeenCalledWith(mockDespencaCmdResult)
  })

  test('!lista chama listaCmd e responde', async () => {
    const msg = makeMsg('!lista')
    await handleMessage(msg)
    expect(msg.reply).toHaveBeenCalledWith(mockListaCmdResult)
  })

  test('!compra chama iniciarCompra com args e from', async () => {
    const msg = makeMsg('!compra Mercadinho Nubank')
    await handleMessage(msg)
    expect(mockIniciarCompra).toHaveBeenCalledWith(
      msg,
      ['Mercadinho', 'Nubank'],
      NUMERO,
      compraEmAndamento
    )
  })

  test('comando desconhecido responde com mensagem de ajuda', async () => {
    const msg = makeMsg('!foobar')
    await handleMessage(msg)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('!ajuda'))
  })
})

// ─── Fluxo de confirmação pendente ───────────────────────────────────────────

describe('confirmação pendente', () => {
  function setPending(confirmar) {
    pendingConfirmation.set(NUMERO, { confirmar })
  }

  test('SIM executa o callback e limpa o pending', async () => {
    const confirmar = jest.fn().mockResolvedValue('Gasto registrado!')
    setPending(confirmar)

    const msg = makeMsg('SIM')
    await handleMessage(msg)

    expect(confirmar).toHaveBeenCalled()
    expect(msg.reply).toHaveBeenCalledWith('Gasto registrado!')
    expect(pendingConfirmation.size).toBe(0)
  })

  test('NÃO cancela e limpa o pending', async () => {
    const confirmar = jest.fn()
    setPending(confirmar)

    const msg = makeMsg('NÃO')
    await handleMessage(msg)

    expect(confirmar).not.toHaveBeenCalled()
    expect(msg.reply).toHaveBeenCalledWith('❌ Operação cancelada.')
    expect(pendingConfirmation.size).toBe(0)
  })

  test('não aceita resposta inválida e mantém o pending', async () => {
    const confirmar = jest.fn()
    setPending(confirmar)

    const msg = makeMsg('talvez')
    await handleMessage(msg)

    expect(confirmar).not.toHaveBeenCalled()
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('SIM'))
    expect(pendingConfirmation.size).toBe(1)
  })

  test('aceita "sim" minúsculo', async () => {
    const confirmar = jest.fn().mockResolvedValue('ok')
    setPending(confirmar)

    const msg = makeMsg('sim')
    await handleMessage(msg)
    expect(confirmar).toHaveBeenCalled()
  })

  test('aceita "nao" sem acento', async () => {
    const confirmar = jest.fn()
    setPending(confirmar)

    const msg = makeMsg('nao')
    await handleMessage(msg)
    expect(confirmar).not.toHaveBeenCalled()
    expect(msg.reply).toHaveBeenCalledWith('❌ Operação cancelada.')
  })
})

// ─── Fluxo de compra em andamento (compraEmAndamento) ─────────────────────────

describe('compraEmAndamento', () => {
  test('mensagem é delegada a handleCompraState quando há compra em andamento', async () => {
    const fakeState = { mercadoId: 1, bancoId: 2, itens: [] }
    compraEmAndamento.set(NUMERO, fakeState)

    const msg = makeMsg('Arroz 2 8,50')
    await handleMessage(msg)

    expect(mockHandleCompraState).toHaveBeenCalledWith(
      msg,
      'Arroz 2 8,50',
      NUMERO,
      fakeState,
      pendingConfirmation,
      compraEmAndamento
    )
  })

  test('pendingConfirmation tem prioridade sobre compraEmAndamento', async () => {
    compraEmAndamento.set(NUMERO, { mercadoId: 1, bancoId: 2, itens: [] })
    const confirmar = jest.fn().mockResolvedValue('ok')
    pendingConfirmation.set(NUMERO, { confirmar })

    const msg = makeMsg('SIM')
    await handleMessage(msg)

    expect(confirmar).toHaveBeenCalled()
    expect(mockHandleCompraState).not.toHaveBeenCalled()
  })

  test('CANCELAR na compra não precisa ser comando — é texto livre', async () => {
    const fakeState = { mercadoId: 1, bancoId: 2, itens: [] }
    compraEmAndamento.set(NUMERO, fakeState)

    const msg = makeMsg('CANCELAR')
    await handleMessage(msg)

    expect(mockHandleCompraState).toHaveBeenCalledWith(
      msg, 'CANCELAR', NUMERO, fakeState, pendingConfirmation, compraEmAndamento
    )
  })
})

// ─── ajudaCmd (função pura) ───────────────────────────────────────────────────

describe('ajudaCmd', () => {
  // Reseta o mock para usar a implementação real neste describe
  let ajudaCmdReal
  beforeAll(() => {
    jest.unmock('../../../whatsapp/commands/ajuda')
    ajudaCmdReal = require('../../../whatsapp/commands/ajuda')
  })

  test('inclui todos os comandos na resposta', () => {
    const resposta = ajudaCmdReal()
    expect(resposta).toContain('!resumo')
    expect(resposta).toContain('!saldo')
    expect(resposta).toContain('!cartoes')
    expect(resposta).toContain('!fixas')
    expect(resposta).toContain('!gasto')
    expect(resposta).toContain('!despenca')
    expect(resposta).toContain('!lista')
    expect(resposta).toContain('!compra')
    expect(resposta).toContain('!ajuda')
  })

  test('menciona os alertas automáticos', () => {
    const resposta = ajudaCmdReal()
    expect(resposta).toContain('Alertas automáticos')
  })

  test('menciona alerta semanal da despença', () => {
    const resposta = ajudaCmdReal()
    expect(resposta).toContain('segunda')
  })
})
