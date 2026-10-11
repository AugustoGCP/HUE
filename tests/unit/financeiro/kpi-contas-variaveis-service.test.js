/**
 * Testes unitários — calcularKpis (Contas Variáveis — Service)
 * Cobre ContasVariaveisService.calcularKpis()
 * Opera sobre objetos Prisma (cv.data como Date), não sobre dataset do DOM.
 * Lógica pura: sem banco, sem HTTP.
 */

jest.mock('../../../lib/prisma', () => ({}))

const { calcularKpis } = require('../../../services/contas-variaveis.service')

// Referência UTC fixa: maio 2026
const AGORA = new Date('2026-05-15T12:00:00.000Z')

function cv(dataIso, valor, categoriaNome = null) {
  return {
    data:      new Date(dataIso + 'T12:00:00.000Z'),
    valor,
    categoria: categoriaNome ? { nome: categoriaNome } : null
  }
}

// ─── filtragem por mês ────────────────────────────────────────────────────────

describe('filtragem por mês', () => {
  test('inclui apenas registros do mês/ano atual (UTC)', () => {
    const lista = [
      cv('2026-05-01', 100, 'Alimentação'),
      cv('2026-04-30', 200, 'Transporte'),  // mês anterior
      cv('2026-06-01', 300, 'Lazer'),        // próximo mês
      cv('2025-05-10', 400, 'Saúde'),        // ano anterior
    ]
    const { lancamentos, totalMes } = calcularKpis(lista, AGORA)
    expect(lancamentos).toBe(1)
    expect(totalMes).toBeCloseTo(100)
  })

  test('lista vazia retorna zeros', () => {
    const { totalMes, mediaDiaria, lancamentos, maiorCat, catEntries } = calcularKpis([], AGORA)
    expect(totalMes).toBe(0)
    expect(mediaDiaria).toBe(0)
    expect(lancamentos).toBe(0)
    expect(maiorCat).toBe('—')
    expect(catEntries).toHaveLength(0)
  })

  test('sem registros no mês atual retorna zeros', () => {
    const lista = [cv('2026-04-01', 500)]
    const { totalMes, lancamentos } = calcularKpis(lista, AGORA)
    expect(totalMes).toBe(0)
    expect(lancamentos).toBe(0)
  })
})

// ─── totalMes ─────────────────────────────────────────────────────────────────

describe('totalMes', () => {
  test('soma todos os valores do mês atual', () => {
    const lista = [
      cv('2026-05-01', 30),
      cv('2026-05-15', 70),
      cv('2026-05-31', 100),
    ]
    expect(calcularKpis(lista, AGORA).totalMes).toBeCloseTo(200)
  })

  test('valor decimal é somado corretamente', () => {
    const lista = [cv('2026-05-01', 49.99), cv('2026-05-02', 0.01)]
    expect(calcularKpis(lista, AGORA).totalMes).toBeCloseTo(50)
  })
})

// ─── mediaDiaria ──────────────────────────────────────────────────────────────

describe('mediaDiaria', () => {
  test('totalMes / dias do mês (maio tem 31 dias)', () => {
    const lista = [cv('2026-05-01', 310)]
    const { mediaDiaria } = calcularKpis(lista, AGORA)
    expect(mediaDiaria).toBeCloseTo(310 / 31)
  })

  test('mês com 28 dias (fevereiro 2026)', () => {
    const agoraFev = new Date('2026-02-15T12:00:00.000Z')
    const lista = [cv('2026-02-10', 280)]
    const { mediaDiaria } = calcularKpis(lista, agoraFev)
    expect(mediaDiaria).toBeCloseTo(280 / 28)
  })

  test('sem registros resulta em mediaDiaria 0', () => {
    expect(calcularKpis([], AGORA).mediaDiaria).toBe(0)
  })
})

// ─── maiorCat e catEntries ────────────────────────────────────────────────────

describe('maiorCat e catEntries', () => {
  test('retorna a categoria com maior soma', () => {
    const lista = [
      cv('2026-05-01', 300, 'Alimentação'),
      cv('2026-05-02', 100, 'Transporte'),
      cv('2026-05-03', 200, 'Alimentação'),
    ]
    const { maiorCat, catEntries } = calcularKpis(lista, AGORA)
    expect(maiorCat).toBe('Alimentação')
    expect(catEntries[0]).toEqual(['Alimentação', 500])
  })

  test('catEntries ordenado do maior para o menor', () => {
    const lista = [
      cv('2026-05-01', 10, 'A'),
      cv('2026-05-02', 50, 'B'),
      cv('2026-05-03', 30, 'C'),
    ]
    const { catEntries } = calcularKpis(lista, AGORA)
    expect(catEntries.map(([nome]) => nome)).toEqual(['B', 'C', 'A'])
  })

  test('conta sem categoria agrupa em "Sem categoria"', () => {
    const lista = [cv('2026-05-01', 80, null), cv('2026-05-02', 20, null)]
    const { maiorCat, catEntries } = calcularKpis(lista, AGORA)
    expect(maiorCat).toBe('Sem categoria')
    expect(catEntries).toHaveLength(1)
    expect(catEntries[0]).toEqual(['Sem categoria', 100])
  })

  test('sem registros retorna maiorCat "—" e catEntries vazio', () => {
    const { maiorCat, catEntries } = calcularKpis([], AGORA)
    expect(maiorCat).toBe('—')
    expect(catEntries).toHaveLength(0)
  })
})

// ─── lancamentos ─────────────────────────────────────────────────────────────

describe('lancamentos', () => {
  test('conta apenas registros do mês atual', () => {
    const lista = [
      cv('2026-05-01', 10),
      cv('2026-05-15', 20),
      cv('2026-04-01', 30),
    ]
    expect(calcularKpis(lista, AGORA).lancamentos).toBe(2)
  })
})
