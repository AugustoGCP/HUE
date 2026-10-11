/**
 * Testes unitários — alertaDespenca (scheduler)
 *
 * Cobre:
 *  1. Bot desativado ou sem número — não envia nada
 *  2. Todos os itens OK — não envia nada
 *  3. Despença vazia — não envia nada
 *  4. Itens esgotados — envia mensagem com seção vermelha
 *  5. Itens com estoque baixo — envia mensagem com seção amarela
 *  6. Mix esgotado+baixo — envia ambas as seções
 *  7. Erro interno — não propaga exceção
 */

// ─── Mocks ────────────────────────────────────────────────────────────────────

const mockSistemaService = {
  isAtivo:             jest.fn(),
  getNumeroAutorizado: jest.fn()
}
jest.mock('../../../services/sistema.service', () => mockSistemaService)

const mockDespencaItens = []
jest.mock('../../../services/despenca.service', () => ({
  listar: jest.fn(() => Promise.resolve(mockDespencaItens))
}))

// Evitar que os outros serviços e o prisma tentem conectar ao banco
jest.mock('../../../services/cartoes.service', () => ({ listar: jest.fn() }))
jest.mock('../../../services/dashboard.service', () => ({ resumo: jest.fn() }))
jest.mock('../../../lib/prisma', () => ({ contaFixa: { findMany: jest.fn() } }))

const { alertaDespenca } = require('../../../whatsapp/scheduler')

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeClient() {
  return { sendMessage: jest.fn().mockResolvedValue(undefined) }
}

function makeItem(nome, qtdAtual, qtdMinima, unidade, status) {
  return { produto: { nome }, qtdAtual, qtdMinima, unidade, status }
}

const NUMERO = '5511999999999'

beforeEach(() => {
  jest.clearAllMocks()
  mockDespencaItens.length = 0
  mockSistemaService.isAtivo.mockResolvedValue(true)
  mockSistemaService.getNumeroAutorizado.mockResolvedValue(NUMERO)
})

// ─── Testes ───────────────────────────────────────────────────────────────────

test('bot desativado — não envia mensagem', async () => {
  mockSistemaService.isAtivo.mockResolvedValue(false)
  const client = makeClient()
  await alertaDespenca(client)
  expect(client.sendMessage).not.toHaveBeenCalled()
})

test('número não configurado — não envia mensagem', async () => {
  mockSistemaService.getNumeroAutorizado.mockResolvedValue(null)
  const client = makeClient()
  await alertaDespenca(client)
  expect(client.sendMessage).not.toHaveBeenCalled()
})

test('despença vazia — não envia mensagem', async () => {
  const client = makeClient()
  await alertaDespenca(client)
  expect(client.sendMessage).not.toHaveBeenCalled()
})

test('todos os itens OK — não envia mensagem', async () => {
  mockDespencaItens.push(
    makeItem('Arroz',  5, 1, 'kg', 'OK'),
    makeItem('Feijão', 3, 1, 'kg', 'OK')
  )
  const client = makeClient()
  await alertaDespenca(client)
  expect(client.sendMessage).not.toHaveBeenCalled()
})

test('item ESGOTADO — envia alerta com seção vermelha', async () => {
  mockDespencaItens.push(makeItem('Óleo', 0, 1, 'L', 'ESGOTADO'))
  const client = makeClient()
  await alertaDespenca(client)
  expect(client.sendMessage).toHaveBeenCalledTimes(1)
  const msg = client.sendMessage.mock.calls[0][1]
  expect(msg).toContain('Alerta de Despença')
  expect(msg).toContain('🔴')
  expect(msg).toContain('Óleo')
})

test('item BAIXO — envia alerta com seção amarela', async () => {
  mockDespencaItens.push(makeItem('Feijão', 0.5, 1, 'kg', 'BAIXO'))
  const client = makeClient()
  await alertaDespenca(client)
  expect(client.sendMessage).toHaveBeenCalledTimes(1)
  const msg = client.sendMessage.mock.calls[0][1]
  expect(msg).toContain('🟡')
  expect(msg).toContain('Feijão')
  expect(msg).toContain('mín:')
})

test('mix esgotado+baixo — envia ambas as seções', async () => {
  mockDespencaItens.push(
    makeItem('Arroz',  0,   1, 'kg', 'ESGOTADO'),
    makeItem('Feijão', 0.5, 1, 'kg', 'BAIXO')
  )
  const client = makeClient()
  await alertaDespenca(client)
  const msg = client.sendMessage.mock.calls[0][1]
  expect(msg).toContain('🔴')
  expect(msg).toContain('🟡')
  expect(msg).toContain('!lista')
})

test('envia para o número autorizado com sufixo @c.us', async () => {
  mockDespencaItens.push(makeItem('Óleo', 0, 1, 'L', 'ESGOTADO'))
  const client = makeClient()
  await alertaDespenca(client)
  expect(client.sendMessage).toHaveBeenCalledWith(`${NUMERO}@c.us`, expect.any(String))
})

test('erro interno — não propaga exceção', async () => {
  const DespencaService = require('../../../services/despenca.service')
  DespencaService.listar.mockRejectedValue(new Error('DB error'))
  const client = makeClient()
  await expect(alertaDespenca(client)).resolves.not.toThrow()
  expect(client.sendMessage).not.toHaveBeenCalled()
})
