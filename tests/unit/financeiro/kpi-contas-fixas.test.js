/**
 * Testes unitários — calcularKpis (Contas Fixas)
 * Cobre o método ContasFixasService.calcularKpis()
 * Lógica pura: sem banco, sem HTTP.
 */

jest.mock('../../../lib/prisma', () => ({}))

const { calcularKpis } = require('../../../services/contas-fixas.service')

function cf(valor, status, categoriaNome = null) {
  return {
    valor,
    status,
    categoria: categoriaNome ? { nome: categoriaNome } : null
  }
}

// ─── totalGeral ───────────────────────────────────────────────────────────────

describe('totalGeral', () => {
  test('soma todos os valores independente de status', () => {
    const lista = [cf(100, 'PENDENTE'), cf(200, 'PAGO'), cf(300, 'VENCIDO')]
    expect(calcularKpis(lista).totalGeral).toBeCloseTo(600)
  })

  test('lista vazia retorna zero', () => {
    expect(calcularKpis([]).totalGeral).toBe(0)
  })

  test('valor como string decimal é convertido corretamente', () => {
    const lista = [cf('49.99', 'PENDENTE'), cf('0.01', 'PAGO')]
    expect(calcularKpis(lista).totalGeral).toBeCloseTo(50)
  })
})

// ─── totalPago ────────────────────────────────────────────────────────────────

describe('totalPago', () => {
  test('soma apenas contas com status PAGO', () => {
    const lista = [cf(100, 'PENDENTE'), cf(200, 'PAGO'), cf(300, 'PAGO')]
    expect(calcularKpis(lista).totalPago).toBeCloseTo(500)
  })

  test('sem contas PAGO retorna zero', () => {
    const lista = [cf(100, 'PENDENTE'), cf(200, 'VENCIDO')]
    expect(calcularKpis(lista).totalPago).toBe(0)
  })
})

// ─── totalPendente ────────────────────────────────────────────────────────────

describe('totalPendente', () => {
  test('soma apenas contas com status PENDENTE', () => {
    const lista = [cf(100, 'PENDENTE'), cf(50, 'PENDENTE'), cf(200, 'PAGO')]
    expect(calcularKpis(lista).totalPendente).toBeCloseTo(150)
  })

  test('sem contas PENDENTE retorna zero', () => {
    expect(calcularKpis([cf(500, 'PAGO')]).totalPendente).toBe(0)
  })
})

// ─── totalVencido ─────────────────────────────────────────────────────────────

describe('totalVencido', () => {
  test('soma apenas contas com status VENCIDO', () => {
    const lista = [cf(400, 'VENCIDO'), cf(100, 'PENDENTE'), cf(600, 'VENCIDO')]
    expect(calcularKpis(lista).totalVencido).toBeCloseTo(1000)
  })

  test('sem contas VENCIDO retorna zero', () => {
    expect(calcularKpis([cf(200, 'PENDENTE')]).totalVencido).toBe(0)
  })
})

// ─── catEntries ───────────────────────────────────────────────────────────────

describe('catEntries', () => {
  test('agrupa valores por categoria e ordena do maior para o menor', () => {
    const lista = [
      cf(100, 'PENDENTE', 'Alimentação'),
      cf(500, 'PAGO',     'Moradia'),
      cf(200, 'PENDENTE', 'Alimentação'),
    ]
    const { catEntries } = calcularKpis(lista)
    expect(catEntries[0]).toEqual(['Moradia', 500])
    expect(catEntries[1]).toEqual(['Alimentação', 300])
  })

  test('conta sem categoria agrupa em "Sem categoria"', () => {
    const lista = [cf(150, 'PENDENTE', null), cf(50, 'PAGO', null)]
    const { catEntries } = calcularKpis(lista)
    expect(catEntries).toHaveLength(1)
    expect(catEntries[0]).toEqual(['Sem categoria', 200])
  })

  test('lista vazia retorna catEntries vazio', () => {
    expect(calcularKpis([]).catEntries).toHaveLength(0)
  })

  test('catEntries ordenado por valor decrescente', () => {
    const lista = [
      cf(10, 'PENDENTE', 'A'),
      cf(50, 'PENDENTE', 'B'),
      cf(30, 'PENDENTE', 'C'),
    ]
    const { catEntries } = calcularKpis(lista)
    expect(catEntries.map(([nome]) => nome)).toEqual(['B', 'C', 'A'])
  })

  test('todas as contas com categoria diferente geram entradas separadas', () => {
    const lista = [
      cf(100, 'PENDENTE', 'Internet'),
      cf(200, 'PENDENTE', 'Aluguel'),
      cf(80,  'PENDENTE', 'Água'),
    ]
    const { catEntries } = calcularKpis(lista)
    expect(catEntries).toHaveLength(3)
  })
})

// ─── consistência entre totais ────────────────────────────────────────────────

describe('consistência dos totais', () => {
  test('totalGeral === totalPago + totalPendente + totalVencido', () => {
    const lista = [
      cf(100, 'PAGO'),
      cf(200, 'PENDENTE'),
      cf(300, 'VENCIDO'),
    ]
    const { totalGeral, totalPago, totalPendente, totalVencido } = calcularKpis(lista)
    expect(totalGeral).toBeCloseTo(totalPago + totalPendente + totalVencido)
  })
})
