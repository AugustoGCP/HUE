/**
 * Testes unitários — calcularKPIsCV
 * Cobre o módulo public/js/kpi-contas-variaveis.js
 * Lógica pura: sem DOM, sem banco, sem HTTP.
 */

const { calcularKPIsCV } = require('../../../public/js/kpi-contas-variaveis')

// Data de referência fixa: maio de 2026
const AGORA = new Date('2026-05-15')

function row(dataIso, valorRaw, categoriaNome = '—') {
  return { dataIso, valorRaw: String(valorRaw), categoriaNome }
}

// ─── Filtragem por mês ────────────────────────────────────────────────────────

describe('filtragem por mês', () => {
  test('inclui apenas linhas do mês/ano atual', () => {
    const rows = [
      row('2026-05-01', 100, 'Alimentação'),
      row('2026-04-30', 200, 'Transporte'),  // mês anterior
      row('2026-06-01', 300, 'Lazer'),        // mês seguinte
      row('2025-05-01', 400, 'Alimentação'),  // ano anterior
    ]
    const { lancamentos, totalMes } = calcularKPIsCV(rows, AGORA)
    expect(lancamentos).toBe(1)
    expect(totalMes).toBeCloseTo(100)
  })

  test('sem lançamentos no mês retorna zeros e maiorCat "—"', () => {
    const rows = [row('2026-04-01', 500, 'Saúde')]
    const { totalMes, mediaDiaria, lancamentos, maiorCat } = calcularKPIsCV(rows, AGORA)
    expect(totalMes).toBe(0)
    expect(mediaDiaria).toBe(0)
    expect(lancamentos).toBe(0)
    expect(maiorCat).toBe('—')
  })

  test('lista vazia retorna zeros', () => {
    const { totalMes, mediaDiaria, lancamentos, maiorCat, catEntries } = calcularKPIsCV([], AGORA)
    expect(totalMes).toBe(0)
    expect(mediaDiaria).toBe(0)
    expect(lancamentos).toBe(0)
    expect(maiorCat).toBe('—')
    expect(catEntries).toHaveLength(0)
  })

  test('linha com dataIso ausente é ignorada', () => {
    const rows = [
      { dataIso: '', valorRaw: '100', categoriaNome: 'X' },
      { dataIso: null, valorRaw: '200', categoriaNome: 'Y' },
      row('2026-05-10', 50, 'Z'),
    ]
    const { lancamentos } = calcularKPIsCV(rows, AGORA)
    expect(lancamentos).toBe(1)
  })
})

// ─── totalMes ─────────────────────────────────────────────────────────────────

describe('totalMes', () => {
  test('soma todos os valores do mês', () => {
    const rows = [
      row('2026-05-01', 30),
      row('2026-05-10', 70),
      row('2026-05-31', 100),
    ]
    const { totalMes } = calcularKPIsCV(rows, AGORA)
    expect(totalMes).toBeCloseTo(200)
  })

  test('valor como string decimal é parseado corretamente', () => {
    const rows = [row('2026-05-01', '49.99'), row('2026-05-02', '0.01')]
    const { totalMes } = calcularKPIsCV(rows, AGORA)
    expect(totalMes).toBeCloseTo(50)
  })

  test('valorRaw ausente ou vazio conta como zero', () => {
    const rows = [
      { dataIso: '2026-05-01', valorRaw: '', categoriaNome: '—' },
      { dataIso: '2026-05-02', valorRaw: undefined, categoriaNome: '—' },
      row('2026-05-03', 50),
    ]
    const { totalMes } = calcularKPIsCV(rows, AGORA)
    expect(totalMes).toBeCloseTo(50)
  })
})

// ─── mediaDiaria ──────────────────────────────────────────────────────────────

describe('mediaDiaria', () => {
  test('totalMes / dias do mês (maio tem 31 dias)', () => {
    const rows = [row('2026-05-01', 310)]
    const { mediaDiaria } = calcularKPIsCV(rows, AGORA)
    expect(mediaDiaria).toBeCloseTo(310 / 31)
  })

  test('mês com 28 dias (fevereiro 2026)', () => {
    const agoraFev = new Date('2026-02-15')
    const rows = [row('2026-02-10', 280)]
    const { mediaDiaria } = calcularKPIsCV(rows, agoraFev)
    expect(mediaDiaria).toBeCloseTo(280 / 28)
  })

  test('sem lançamentos resulta em mediaDiaria 0', () => {
    const { mediaDiaria } = calcularKPIsCV([], AGORA)
    expect(mediaDiaria).toBe(0)
  })
})

// ─── maiorCat e catEntries ────────────────────────────────────────────────────

describe('maiorCat e catEntries', () => {
  test('retorna a categoria com maior soma', () => {
    const rows = [
      row('2026-05-01', 300, 'Alimentação'),
      row('2026-05-02', 100, 'Transporte'),
      row('2026-05-03', 200, 'Alimentação'),
    ]
    const { maiorCat, catEntries } = calcularKPIsCV(rows, AGORA)
    expect(maiorCat).toBe('Alimentação')
    expect(catEntries[0]).toEqual(['Alimentação', 500])
    expect(catEntries[1]).toEqual(['Transporte', 100])
  })

  test('catEntries ordenado do maior para o menor', () => {
    const rows = [
      row('2026-05-01', 10, 'A'),
      row('2026-05-02', 50, 'B'),
      row('2026-05-03', 30, 'C'),
    ]
    const { catEntries } = calcularKPIsCV(rows, AGORA)
    expect(catEntries.map(([nome]) => nome)).toEqual(['B', 'C', 'A'])
  })

  test('linha sem categoriaNome agrupa em "—"', () => {
    const rows = [
      { dataIso: '2026-05-01', valorRaw: '80', categoriaNome: '' },
      { dataIso: '2026-05-02', valorRaw: '20', categoriaNome: undefined },
    ]
    const { maiorCat, catEntries } = calcularKPIsCV(rows, AGORA)
    expect(maiorCat).toBe('—')
    expect(catEntries).toHaveLength(1)
    expect(catEntries[0]).toEqual(['—', 100])
  })

  test('uma única categoria', () => {
    const rows = [row('2026-05-05', 99, 'Saúde')]
    const { maiorCat, catEntries } = calcularKPIsCV(rows, AGORA)
    expect(maiorCat).toBe('Saúde')
    expect(catEntries).toHaveLength(1)
  })

  test('sem lançamentos retorna catEntries vazio', () => {
    const { catEntries } = calcularKPIsCV([], AGORA)
    expect(catEntries).toHaveLength(0)
  })
})

// ─── lancamentos ─────────────────────────────────────────────────────────────

describe('lancamentos', () => {
  test('conta apenas linhas do mês atual', () => {
    const rows = [
      row('2026-05-01', 10),
      row('2026-05-15', 20),
      row('2026-04-01', 30),
    ]
    const { lancamentos } = calcularKPIsCV(rows, AGORA)
    expect(lancamentos).toBe(2)
  })
})
