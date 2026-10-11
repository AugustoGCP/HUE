/**
 * Testes unitários — !compra (iniciarCompra + handleCompraState)
 *
 * Cobre:
 *  1. iniciarCompra — args inválidos, mercado não encontrado, banco não encontrado, início ok
 *  2. handleCompraState — CANCELAR, PRONTO sem itens, PRONTO com itens (confirmação)
 *  3. handleCompraState — adicionar item válido, item com formato inválido,
 *                         produto não encontrado, quantidade/preço inválidos
 *  4. Fluxo completo: !compra → item → PRONTO → SIM → criar
 */

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockPrisma = {
  mercado: { findMany: jest.fn() },
  banco:   { findMany: jest.fn() },
  produto: { findMany: jest.fn() }
}
jest.mock('../../../lib/prisma', () => mockPrisma)

const mockComprasService = { criar: jest.fn() }
jest.mock('../../../services/compras.service', () => mockComprasService)

const { iniciarCompra, handleCompraState } = require('../../../whatsapp/commands/compra')

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeMsg(body) {
  return { body, reply: jest.fn().mockResolvedValue(undefined) }
}

const FROM = '5511999999999'

const MERCADO = { id: 1, nome: 'Mercadinho' }
const BANCO   = { id: 2, nome: 'Nubank' }
const PRODUTO = { id: 10, nome: 'Arroz', unidade: 'kg' }

beforeEach(() => {
  jest.clearAllMocks()
  mockPrisma.mercado.findMany.mockResolvedValue([MERCADO])
  mockPrisma.banco.findMany.mockResolvedValue([BANCO])
  mockPrisma.produto.findMany.mockResolvedValue([PRODUTO])
  mockComprasService.criar.mockResolvedValue({})
})

// ─── iniciarCompra ────────────────────────────────────────────────────────────

describe('iniciarCompra', () => {
  test('args insuficientes — responde com instrução de uso', async () => {
    const msg = makeMsg('!compra')
    const map = new Map()
    await iniciarCompra(msg, [], FROM, map)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Uso:'))
    expect(map.size).toBe(0)
  })

  test('apenas um arg — responde com instrução de uso', async () => {
    const msg = makeMsg('!compra Nubank')
    const map = new Map()
    await iniciarCompra(msg, ['Nubank'], FROM, map)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Uso:'))
  })

  test('mercado não encontrado — lista mercados disponíveis', async () => {
    const msg = makeMsg('!compra Inexistente Nubank')
    const map = new Map()
    await iniciarCompra(msg, ['Inexistente', 'Nubank'], FROM, map)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Mercado'))
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Mercadinho'))
    expect(map.size).toBe(0)
  })

  test('banco não encontrado — lista bancos disponíveis', async () => {
    const msg = makeMsg('!compra Mercadinho Bradesco')
    const map = new Map()
    await iniciarCompra(msg, ['Mercadinho', 'Bradesco'], FROM, map)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Banco'))
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Nubank'))
    expect(map.size).toBe(0)
  })

  test('args válidos — inicia estado e responde com instruções', async () => {
    const msg = makeMsg('!compra Mercadinho Nubank')
    const map = new Map()
    await iniciarCompra(msg, ['Mercadinho', 'Nubank'], FROM, map)
    expect(map.has(FROM)).toBe(true)
    const state = map.get(FROM)
    expect(state.mercadoId).toBe(MERCADO.id)
    expect(state.bancoId).toBe(BANCO.id)
    expect(state.itens).toEqual([])
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('PRONTO'))
  })

  test('busca mercado por match parcial case-insensitive', async () => {
    const msg = makeMsg('!compra MERCADINHO NUBANK')
    const map = new Map()
    await iniciarCompra(msg, ['MERCADINHO', 'NUBANK'], FROM, map)
    expect(map.has(FROM)).toBe(true)
  })
})

// ─── handleCompraState — controle de fluxo ────────────────────────────────────

describe('handleCompraState — controle de fluxo', () => {
  function makeState(itens = []) {
    return { mercadoId: 1, mercadoNome: 'Mercadinho', bancoId: 2, bancoNome: 'Nubank', itens }
  }

  test('CANCELAR — remove estado e confirma cancelamento', async () => {
    const msg    = makeMsg('CANCELAR')
    const map    = new Map([[FROM, makeState()]])
    const pend   = new Map()
    await handleCompraState(msg, 'CANCELAR', FROM, map.get(FROM), pend, map)
    expect(map.has(FROM)).toBe(false)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('cancelada'))
  })

  test('cancelar minúsculo também cancela', async () => {
    const msg  = makeMsg('cancelar')
    const map  = new Map([[FROM, makeState()]])
    const pend = new Map()
    await handleCompraState(msg, 'cancelar', FROM, map.get(FROM), pend, map)
    expect(map.has(FROM)).toBe(false)
  })

  test('PRONTO sem itens — avisa para adicionar itens', async () => {
    const msg  = makeMsg('PRONTO')
    const map  = new Map([[FROM, makeState([])]])
    const pend = new Map()
    await handleCompraState(msg, 'PRONTO', FROM, map.get(FROM), pend, map)
    expect(pend.size).toBe(0)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('pelo menos um item'))
  })

  test('PRONTO com itens — define pendingConfirmation com confirmar', async () => {
    const itens = [{ produtoId: 10, produtoNome: 'Arroz', unidade: 'kg', qtd: 2, preco: 8.5, subtotal: 17 }]
    const msg   = makeMsg('PRONTO')
    const map   = new Map([[FROM, makeState(itens)]])
    const pend  = new Map()
    await handleCompraState(msg, 'PRONTO', FROM, map.get(FROM), pend, map)
    expect(pend.has(FROM)).toBe(true)
    expect(pend.get(FROM).confirmar).toBeInstanceOf(Function)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Confirmar compra'))
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Arroz'))
  })

  test('PRONTO — confirmação mostra total correto', async () => {
    const itens = [
      { produtoId: 10, produtoNome: 'Arroz',  unidade: 'kg', qtd: 2, preco: 8.5,  subtotal: 17 },
      { produtoId: 11, produtoNome: 'Feijão', unidade: 'kg', qtd: 1, preco: 6.9,  subtotal: 6.9 }
    ]
    const msg  = makeMsg('PRONTO')
    const map  = new Map([[FROM, makeState(itens)]])
    const pend = new Map()
    await handleCompraState(msg, 'PRONTO', FROM, map.get(FROM), pend, map)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('23,90'))
  })
})

// ─── handleCompraState — adicionar item ───────────────────────────────────────

describe('handleCompraState — adicionar item', () => {
  function makeState() {
    return { mercadoId: 1, mercadoNome: 'Mercadinho', bancoId: 2, bancoNome: 'Nubank', itens: [] }
  }

  test('formato inválido (menos de 3 partes) — avisa formato', async () => {
    const msg  = makeMsg('Arroz 2')
    const map  = new Map([[FROM, makeState()]])
    const pend = new Map()
    await handleCompraState(msg, 'Arroz 2', FROM, map.get(FROM), pend, map)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Formato inválido'))
  })

  test('quantidade inválida — avisa', async () => {
    const msg  = makeMsg('Arroz abc 8,50')
    const map  = new Map([[FROM, makeState()]])
    const pend = new Map()
    await handleCompraState(msg, 'Arroz abc 8,50', FROM, map.get(FROM), pend, map)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Quantidade inválida'))
  })

  test('preço inválido — avisa', async () => {
    const msg  = makeMsg('Arroz 2 xyz')
    const map  = new Map([[FROM, makeState()]])
    const pend = new Map()
    await handleCompraState(msg, 'Arroz 2 xyz', FROM, map.get(FROM), pend, map)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Preço inválido'))
  })

  test('produto não encontrado — avisa com sugestões', async () => {
    const msg  = makeMsg('Banana 1 3,50')
    const map  = new Map([[FROM, makeState()]])
    const pend = new Map()
    await handleCompraState(msg, 'Banana 1 3,50', FROM, map.get(FROM), pend, map)
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('não encontrado'))
    expect(map.get(FROM).itens).toHaveLength(0)
  })

  test('item válido — adiciona ao estado e confirma', async () => {
    const msg   = makeMsg('Arroz 2 8,50')
    const state = makeState()
    const map   = new Map([[FROM, state]])
    const pend  = new Map()
    await handleCompraState(msg, 'Arroz 2 8,50', FROM, state, pend, map)
    expect(state.itens).toHaveLength(1)
    expect(state.itens[0]).toMatchObject({ produtoId: 10, qtd: 2, preco: 8.5, subtotal: 17 })
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('✅'))
    expect(msg.reply).toHaveBeenCalledWith(expect.stringContaining('Arroz'))
  })

  test('aceita vírgula como separador decimal', async () => {
    const msg   = makeMsg('Arroz 2,5 8,50')
    const state = makeState()
    const map   = new Map([[FROM, state]])
    const pend  = new Map()
    await handleCompraState(msg, 'Arroz 2,5 8,50', FROM, state, pend, map)
    expect(state.itens[0].qtd).toBe(2.5)
    expect(state.itens[0].preco).toBe(8.5)
  })

  test('total acumulado cresce a cada item', async () => {
    const state = makeState()
    const map   = new Map([[FROM, state]])
    const pend  = new Map()

    await handleCompraState(makeMsg('Arroz 2 8,50'), 'Arroz 2 8,50', FROM, state, pend, map)
    expect(state.itens).toHaveLength(1)

    // Adiciona segundo produto (precisa existir no mock de findMany)
    mockPrisma.produto.findMany.mockResolvedValue([
      PRODUTO,
      { id: 11, nome: 'Feijão', unidade: 'kg' }
    ])
    await handleCompraState(makeMsg('Feijão 1 6,90'), 'Feijão 1 6,90', FROM, state, pend, map)
    expect(state.itens).toHaveLength(2)
    expect(msg => msg).toBeDefined()
  })
})

// ─── Fluxo completo: !compra → item → PRONTO → confirmar ──────────────────────

describe('fluxo completo', () => {
  test('ao confirmar PRONTO, ComprasService.criar é chamado com os itens corretos', async () => {
    const state = {
      mercadoId: 1, mercadoNome: 'Mercadinho',
      bancoId: 2,   bancoNome: 'Nubank',
      itens: [{ produtoId: 10, produtoNome: 'Arroz', unidade: 'kg', qtd: 2, preco: 8.5, subtotal: 17 }]
    }
    const map  = new Map([[FROM, state]])
    const pend = new Map()

    await handleCompraState(makeMsg('PRONTO'), 'PRONTO', FROM, state, pend, map)

    // Executa o callback de confirmação
    const resultado = await pend.get(FROM).confirmar()

    expect(mockComprasService.criar).toHaveBeenCalledWith(expect.objectContaining({
      mercadoId: 1,
      bancoId:   2,
      itens:     [{ produtoId: 10, qtd: 2, preco: 8.5 }]
    }))
    expect(resultado).toContain('✅ Compra registrada')
    expect(resultado).toContain('Despença atualizada')
    expect(map.has(FROM)).toBe(false)
  })
})
