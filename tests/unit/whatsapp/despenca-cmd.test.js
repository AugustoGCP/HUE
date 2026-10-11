/**
 * Testes unitários — !despenca e !lista
 *
 * Cobre:
 *  1. despencaCmd — despença vazia, apenas ok, esgotados, baixos, mix completo
 *  2. listaCmd    — tudo ok, só esgotados, só baixos, mix esgotado+baixo
 *  3. fmtQtd      — formatação de quantidade com e sem unidade
 */

const mockItens = []
jest.mock('../../../services/despenca.service', () => ({
  listar: jest.fn(() => Promise.resolve(mockItens))
}))

const DespencaService          = require('../../../services/despenca.service')
const { despencaCmd, listaCmd, fmtQtd } = require('../../../whatsapp/commands/despenca')

function makeItem(nome, qtdAtual, qtdMinima, unidade, status) {
  return { produto: { nome }, qtdAtual, qtdMinima, unidade, status }
}

beforeEach(() => {
  jest.clearAllMocks()
  mockItens.length = 0
})

// ─── fmtQtd ───────────────────────────────────────────────────────────────────

describe('fmtQtd', () => {
  test('inteiro sem unidade', () => expect(fmtQtd(2, null)).toBe('2'))
  test('inteiro com unidade', () => expect(fmtQtd(3, 'kg')).toBe('3 kg'))
  test('decimal sem unidade', () => expect(fmtQtd(0.5, null)).toBe('0,5'))
  test('decimal com unidade', () => expect(fmtQtd(1.5, 'L')).toBe('1,5 L'))
  test('zero com unidade',    () => expect(fmtQtd(0, 'un')).toBe('0 un'))
})

// ─── despencaCmd ──────────────────────────────────────────────────────────────

describe('despencaCmd', () => {
  test('despença vazia', async () => {
    const res = await despencaCmd()
    expect(res).toContain('Nenhum item cadastrado')
  })

  test('apenas itens OK — lista todos com quantidade', async () => {
    mockItens.push(
      makeItem('Arroz',  5, 2,   'kg', 'OK'),
      makeItem('Feijão', 3, 1,   'kg', 'OK')
    )
    const res = await despencaCmd()
    expect(res).toContain('🟢 *OK (2):*')
    expect(res).toContain('Arroz — 5 kg')
    expect(res).toContain('Feijão — 3 kg')
    expect(res).not.toContain('🔴')
    expect(res).not.toContain('🟡')
  })

  test('item ESGOTADO aparece na seção vermelha', async () => {
    mockItens.push(makeItem('Óleo', 0, 1, 'L', 'ESGOTADO'))
    const res = await despencaCmd()
    expect(res).toContain('🔴 *Esgotados (1):*')
    expect(res).toContain('Óleo')
  })

  test('item BAIXO aparece na seção amarela com qtd mínima', async () => {
    mockItens.push(makeItem('Feijão', 0.5, 1, 'kg', 'BAIXO'))
    const res = await despencaCmd()
    expect(res).toContain('🟡 *Estoque baixo (1):*')
    expect(res).toContain('Feijão')
    expect(res).toContain('mín:')
  })

  test('mix completo mostra todas as seções', async () => {
    mockItens.push(
      makeItem('Arroz',  0,   1, 'kg', 'ESGOTADO'),
      makeItem('Feijão', 0.5, 1, 'kg', 'BAIXO'),
      makeItem('Sal',    2,   1, 'kg', 'OK')
    )
    const res = await despencaCmd()
    expect(res).toContain('🔴')
    expect(res).toContain('🟡')
    expect(res).toContain('🟢')
    expect(res).toContain('(3 itens)')
  })

  test('múltiplos esgotados e baixos — contagens corretas', async () => {
    mockItens.push(
      makeItem('A', 0, 1, null, 'ESGOTADO'),
      makeItem('B', 0, 1, null, 'ESGOTADO'),
      makeItem('C', 0.5, 2, null, 'BAIXO')
    )
    const res = await despencaCmd()
    expect(res).toContain('Esgotados (2)')
    expect(res).toContain('Estoque baixo (1)')
  })
})

// ─── listaCmd ─────────────────────────────────────────────────────────────────

describe('listaCmd', () => {
  test('tudo OK — lista vazia com mensagem positiva', async () => {
    mockItens.push(makeItem('Arroz', 5, 1, 'kg', 'OK'))
    const res = await listaCmd()
    expect(res).toContain('Despença abastecida')
    expect(res).not.toContain('🔴')
  })

  test('despença vazia — lista vazia com mensagem positiva', async () => {
    const res = await listaCmd()
    expect(res).toContain('Despença abastecida')
  })

  test('só esgotados — aparece na lista', async () => {
    mockItens.push(
      makeItem('Arroz', 0, 1, 'kg', 'ESGOTADO'),
      makeItem('Óleo',  0, 1, 'L',  'ESGOTADO')
    )
    const res = await listaCmd()
    expect(res).toContain('📋 *Lista de Compras (2 itens)*')
    expect(res).toContain('🔴 Arroz')
    expect(res).toContain('🔴 Óleo')
  })

  test('só baixos — aparece na lista com qtd', async () => {
    mockItens.push(makeItem('Feijão', 0.5, 1, 'kg', 'BAIXO'))
    const res = await listaCmd()
    expect(res).toContain('📋 *Lista de Compras (1 itens)*')
    expect(res).toContain('🟡 Feijão')
    expect(res).toContain('mín:')
  })

  test('mix esgotado+baixo — ambos na lista', async () => {
    mockItens.push(
      makeItem('Arroz',  0,   1, 'kg', 'ESGOTADO'),
      makeItem('Feijão', 0.5, 1, 'kg', 'BAIXO')
    )
    const res = await listaCmd()
    expect(res).toContain('(2 itens)')
    expect(res).toContain('🔴 Arroz')
    expect(res).toContain('🟡 Feijão')
  })

  test('item esgotado sem unidade não inclui parênteses', async () => {
    mockItens.push(makeItem('Sal', 0, 1, null, 'ESGOTADO'))
    const res = await listaCmd()
    expect(res).toContain('🔴 Sal')
    expect(res).not.toMatch(/Sal \(/)
  })
})
