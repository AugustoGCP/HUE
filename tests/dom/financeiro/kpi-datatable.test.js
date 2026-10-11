/**
 * Testes DOM — KPIs e DataTable de Contas Variáveis
 * Ambiente: jsdom (simula browser)
 *
 * Cobre:
 *  - buildTrCV: dataset attributes corretos no <tr>
 *  - buildTrCV: innerHTML (badge, botão dar baixa, células)
 *  - calcularKPIsCV: integração com linhas geradas por buildTrCV
 *  - Pipeline completo: buildTr → extract dataset → calcularKPIs → dom update
 */

const { buildTrCV, escHtmlCV, badgeHtmlCV } = require('../../../public/js/build-tr-contas-variaveis')
const { calcularKPIsCV }                     = require('../../../public/js/kpi-contas-variaveis')

// Data de referência fixa: maio 2026
const AGORA = new Date('2026-05-15')

// ── Helpers ──────────────────────────────────────────────────────────────────

function cvFixture(overrides = {}) {
  return {
    id:          1,
    descricao:   'Almoço',
    valor:       '45.00',
    data:        '2026-05-03T00:00:00.000Z',
    bancoId:     2,
    categoriaId: 3,
    categoria:   { id: 3, nome: 'Alimentação' },
    banco:       { id: 2, nome: 'Nubank' },
    status:      'PENDENTE',
    ...overrides
  }
}

// ── buildTrCV — dataset attributes ───────────────────────────────────────────

describe('buildTrCV — dataset attributes', () => {
  test('id, descricao, valorRaw, dataIso, bancoId, categoriaId, status', () => {
    const tr = buildTrCV(cvFixture())
    expect(tr.dataset.id).toBe('1')
    expect(tr.dataset.descricao).toBe('Almoço')
    expect(tr.dataset.valorRaw).toBe('45.00')
    expect(tr.dataset.dataIso).toBe('2026-05-03')
    expect(tr.dataset.bancoId).toBe('2')
    expect(tr.dataset.categoriaId).toBe('3')
    expect(tr.dataset.status).toBe('PENDENTE')
  })

  test('categoriaNome vem de cv.categoria.nome', () => {
    const tr = buildTrCV(cvFixture())
    expect(tr.dataset.categoriaNome).toBe('Alimentação')
  })

  test('categoriaNome é "—" quando categoria é null', () => {
    const tr = buildTrCV(cvFixture({ categoria: null, categoriaId: null }))
    expect(tr.dataset.categoriaNome).toBe('—')
  })

  test('categoriaId é string vazia quando null', () => {
    const tr = buildTrCV(cvFixture({ categoria: null, categoriaId: null }))
    expect(tr.dataset.categoriaId).toBe('')
  })

  test('valorRaw formatado com 2 casas decimais', () => {
    const tr = buildTrCV(cvFixture({ valor: 100 }))
    expect(tr.dataset.valorRaw).toBe('100.00')
  })

  test('dataIso é slice UTC do ISO string', () => {
    const tr = buildTrCV(cvFixture({ data: '2026-04-30T22:00:00.000Z' }))
    expect(tr.dataset.dataIso).toBe('2026-04-30')
  })
})

// ── buildTrCV — innerHTML / células ──────────────────────────────────────────

describe('buildTrCV — innerHTML', () => {
  test('primeira célula contém a data formatada dd/mm/yyyy', () => {
    const tr = buildTrCV(cvFixture())
    const tds = tr.querySelectorAll('td')
    expect(tds[0].textContent.trim()).toBe('03/05/2026')
  })

  test('segunda célula contém a descrição', () => {
    const tr = buildTrCV(cvFixture({ descricao: 'Jantar especial' }))
    const tds = tr.querySelectorAll('td')
    expect(tds[1].textContent.trim()).toBe('Jantar especial')
  })

  test('terceira célula contém o nome da categoria', () => {
    const tr = buildTrCV(cvFixture())
    const tds = tr.querySelectorAll('td')
    expect(tds[2].textContent.trim()).toBe('Alimentação')
  })

  test('terceira célula é "—" sem categoria', () => {
    const tr = buildTrCV(cvFixture({ categoria: null, categoriaId: null }))
    const tds = tr.querySelectorAll('td')
    expect(tds[2].textContent.trim()).toBe('—')
  })

  test('quarta célula contém o nome do banco', () => {
    const tr = buildTrCV(cvFixture())
    const tds = tr.querySelectorAll('td')
    expect(tds[3].textContent.trim()).toBe('Nubank')
  })

  test('quinta célula contém o valor formatado BRL', () => {
    const tr = buildTrCV(cvFixture({ valor: '45.00' }))
    const tds = tr.querySelectorAll('td')
    expect(tds[4].textContent.trim()).toContain('45')
  })
})

// ── buildTrCV — badge de status ───────────────────────────────────────────────

describe('buildTrCV — badge de status', () => {
  test('PAGO exibe badge bg-success', () => {
    const tr = buildTrCV(cvFixture({ status: 'PAGO' }))
    const badge = tr.querySelector('.badge.bg-success')
    expect(badge).not.toBeNull()
    expect(badge.textContent).toBe('Pago')
  })

  test('PENDENTE exibe badge bg-warning', () => {
    const tr = buildTrCV(cvFixture({ status: 'PENDENTE' }))
    const badge = tr.querySelector('.badge.bg-warning')
    expect(badge).not.toBeNull()
    expect(badge.textContent).toBe('Pendente')
  })

  test('VENCIDO exibe badge bg-danger', () => {
    const tr = buildTrCV(cvFixture({ status: 'VENCIDO' }))
    const badge = tr.querySelector('.badge.bg-danger')
    expect(badge).not.toBeNull()
    expect(badge.textContent).toBe('Vencido')
  })
})

// ── buildTrCV — botão Dar Baixa ───────────────────────────────────────────────

describe('buildTrCV — botão Dar Baixa', () => {
  test('PENDENTE tem btn-dar-baixa', () => {
    const tr = buildTrCV(cvFixture({ status: 'PENDENTE' }))
    expect(tr.querySelector('.btn-dar-baixa')).not.toBeNull()
  })

  test('VENCIDO tem btn-dar-baixa', () => {
    const tr = buildTrCV(cvFixture({ status: 'VENCIDO' }))
    expect(tr.querySelector('.btn-dar-baixa')).not.toBeNull()
  })

  test('PAGO NÃO tem btn-dar-baixa', () => {
    const tr = buildTrCV(cvFixture({ status: 'PAGO' }))
    expect(tr.querySelector('.btn-dar-baixa')).toBeNull()
  })

  test('sempre tem btn-visualizar, btn-editar, btn-excluir', () => {
    ;['PENDENTE', 'PAGO', 'VENCIDO'].forEach(status => {
      const tr = buildTrCV(cvFixture({ status }))
      expect(tr.querySelector('.btn-visualizar')).not.toBeNull()
      expect(tr.querySelector('.btn-editar')).not.toBeNull()
      expect(tr.querySelector('.btn-excluir')).not.toBeNull()
    })
  })
})

// ── buildTrCV — escaping ──────────────────────────────────────────────────────

describe('buildTrCV — caracteres especiais', () => {
  test('descrição com HTML é escapada no innerHTML', () => {
    const tr = buildTrCV(cvFixture({ descricao: '<script>alert(1)</script>' }))
    expect(tr.innerHTML).not.toContain('<script>')
    expect(tr.innerHTML).toContain('&lt;script&gt;')
  })

  test('dataset.descricao preserva o valor original sem escape', () => {
    const tr = buildTrCV(cvFixture({ descricao: '<b>Teste</b>' }))
    expect(tr.dataset.descricao).toBe('<b>Teste</b>')
  })
})

// ── Integração buildTrCV + calcularKPIsCV ─────────────────────────────────────

describe('integração buildTrCV + calcularKPIsCV', () => {
  function rowsFromTrs(trs) {
    return trs.map(tr => ({
      dataIso:      tr.dataset.dataIso,
      valorRaw:     tr.dataset.valorRaw,
      categoriaNome: tr.dataset.categoriaNome
    }))
  }

  test('totalMes soma valores de linhas do mês atual', () => {
    const trs = [
      buildTrCV(cvFixture({ valor: '100.00', data: '2026-05-01T00:00:00.000Z' })),
      buildTrCV(cvFixture({ valor: '50.00',  data: '2026-05-10T00:00:00.000Z' })),
    ]
    const { totalMes } = calcularKPIsCV(rowsFromTrs(trs), AGORA)
    expect(totalMes).toBeCloseTo(150)
  })

  test('linhas de outros meses são ignoradas nos KPIs', () => {
    const trs = [
      buildTrCV(cvFixture({ valor: '200.00', data: '2026-04-30T00:00:00.000Z' })),
      buildTrCV(cvFixture({ valor: '75.00',  data: '2026-05-05T00:00:00.000Z' })),
    ]
    const { totalMes, lancamentos } = calcularKPIsCV(rowsFromTrs(trs), AGORA)
    expect(totalMes).toBeCloseTo(75)
    expect(lancamentos).toBe(1)
  })

  test('maiorCat vem do dataset.categoriaNome da linha do mês', () => {
    const trs = [
      buildTrCV(cvFixture({ valor: '300', data: '2026-05-01T00:00:00.000Z', categoria: { id: 1, nome: 'Transporte' } })),
      buildTrCV(cvFixture({ valor: '100', data: '2026-05-02T00:00:00.000Z', categoria: { id: 2, nome: 'Lazer' } })),
    ]
    const { maiorCat } = calcularKPIsCV(rowsFromTrs(trs), AGORA)
    expect(maiorCat).toBe('Transporte')
  })

  test('linha sem categoria usa "—" na agregação', () => {
    const trs = [
      buildTrCV(cvFixture({ valor: '50', data: '2026-05-01T00:00:00.000Z', categoria: null, categoriaId: null })),
    ]
    const { maiorCat } = calcularKPIsCV(rowsFromTrs(trs), AGORA)
    expect(maiorCat).toBe('—')
  })

  test('lista vazia: todos KPIs zerados', () => {
    const { totalMes, mediaDiaria, lancamentos, maiorCat } = calcularKPIsCV([], AGORA)
    expect(totalMes).toBe(0)
    expect(mediaDiaria).toBe(0)
    expect(lancamentos).toBe(0)
    expect(maiorCat).toBe('—')
  })
})

// ── Pipeline: DataTable mock → updateKPIs → DOM ───────────────────────────────

describe('pipeline DataTable mock → KPIs → DOM', () => {
  let container

  beforeEach(() => {
    // Montar estrutura mínima de KPI no documento
    container = document.createElement('div')
    container.innerHTML = `
      <h4 id="kpiTotalMes"></h4>
      <h4 id="kpiMediaDiaria"></h4>
      <h4 id="kpiLancamentos"></h4>
      <h4 id="kpiMaiorCat"></h4>
      <div id="catBarras"></div>
    `
    document.body.appendChild(container)
  })

  afterEach(() => {
    document.body.removeChild(container)
  })

  function mockDt(trs) {
    return { rows: () => ({ nodes: () => ({ toArray: () => trs }) }) }
  }

  function runUpdateKPIs(dt, agora) {
    const rows = dt.rows().nodes().toArray().map(tr => ({
      dataIso:      tr.dataset.dataIso,
      valorRaw:     tr.dataset.valorRaw,
      categoriaNome: tr.dataset.categoriaNome
    }))
    const { totalMes, mediaDiaria, lancamentos, maiorCat, catEntries } = calcularKPIsCV(rows, agora)

    document.getElementById('kpiTotalMes').textContent    = totalMes.toFixed(2)
    document.getElementById('kpiMediaDiaria').textContent = mediaDiaria.toFixed(2)
    document.getElementById('kpiLancamentos').textContent = String(lancamentos)
    document.getElementById('kpiMaiorCat').textContent    = maiorCat

    const barrasEl = document.getElementById('catBarras')
    if (catEntries.length === 0) {
      barrasEl.innerHTML = '<p>Nenhum gasto no mês atual.</p>'
    } else {
      barrasEl.innerHTML = catEntries.map(([nome, val]) => `<div data-cat="${nome}" data-val="${val}"></div>`).join('')
    }
  }

  test('atualiza kpiTotalMes com a soma do mês', () => {
    const trs = [
      buildTrCV(cvFixture({ id: 1, valor: '120', data: '2026-05-01T00:00:00.000Z' })),
      buildTrCV(cvFixture({ id: 2, valor: '80',  data: '2026-05-02T00:00:00.000Z' })),
    ]
    runUpdateKPIs(mockDt(trs), AGORA)
    expect(document.getElementById('kpiTotalMes').textContent).toBe('200.00')
  })

  test('atualiza kpiLancamentos com a contagem do mês', () => {
    const trs = [
      buildTrCV(cvFixture({ id: 1, data: '2026-05-01T00:00:00.000Z' })),
      buildTrCV(cvFixture({ id: 2, data: '2026-04-15T00:00:00.000Z' })), // outro mês
    ]
    runUpdateKPIs(mockDt(trs), AGORA)
    expect(document.getElementById('kpiLancamentos').textContent).toBe('1')
  })

  test('kpiMaiorCat mostra a categoria com maior soma', () => {
    const trs = [
      buildTrCV(cvFixture({ id: 1, valor: '500', data: '2026-05-01T00:00:00.000Z', categoria: { id: 1, nome: 'Saúde' } })),
      buildTrCV(cvFixture({ id: 2, valor: '100', data: '2026-05-02T00:00:00.000Z', categoria: { id: 2, nome: 'Lazer' } })),
    ]
    runUpdateKPIs(mockDt(trs), AGORA)
    expect(document.getElementById('kpiMaiorCat').textContent).toBe('Saúde')
  })

  test('sem registros no mês: catBarras mostra mensagem vazia', () => {
    const trs = [
      buildTrCV(cvFixture({ id: 1, data: '2026-04-01T00:00:00.000Z' })),
    ]
    runUpdateKPIs(mockDt(trs), AGORA)
    expect(document.getElementById('catBarras').textContent).toContain('Nenhum gasto')
  })

  test('catBarras renderiza uma entrada por categoria do mês', () => {
    const trs = [
      buildTrCV(cvFixture({ id: 1, valor: '50', data: '2026-05-01T00:00:00.000Z', categoria: { id: 1, nome: 'A' } })),
      buildTrCV(cvFixture({ id: 2, valor: '30', data: '2026-05-02T00:00:00.000Z', categoria: { id: 2, nome: 'B' } })),
    ]
    runUpdateKPIs(mockDt(trs), AGORA)
    const divs = document.getElementById('catBarras').querySelectorAll('[data-cat]')
    expect(divs).toHaveLength(2)
    expect(divs[0].dataset.cat).toBe('A') // maior valor
    expect(divs[1].dataset.cat).toBe('B')
  })

  test('após remover linha o KPI diminui', () => {
    const tr1 = buildTrCV(cvFixture({ id: 1, valor: '100', data: '2026-05-01T00:00:00.000Z' }))
    const tr2 = buildTrCV(cvFixture({ id: 2, valor: '200', data: '2026-05-02T00:00:00.000Z' }))

    // Primeiro com 2 linhas
    runUpdateKPIs(mockDt([tr1, tr2]), AGORA)
    expect(document.getElementById('kpiTotalMes').textContent).toBe('300.00')

    // Simula remoção de tr2 (como DataTable faria)
    runUpdateKPIs(mockDt([tr1]), AGORA)
    expect(document.getElementById('kpiTotalMes').textContent).toBe('100.00')
  })
})
