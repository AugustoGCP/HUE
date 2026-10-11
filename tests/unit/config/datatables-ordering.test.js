/**
 * Testes de contrato — Configuração do DataTables
 *
 * Garante que:
 *  1. dashboard.js define ordering: false no commonConfig (única fonte de config global)
 *  2. As views financeiras usam retrieve: true para reaproveitar a instância do dashboard.js
 *     e NÃO usam destroy: true (o que sobrescreve a config e causa regressões de ordenação)
 *
 * Contexto: o dashboard.js é carregado em todas as páginas e inicializa as DataTables.
 * As views recuperam a instância via retrieve: true. Se dashboard.js perder ordering: false,
 * o DataTable volta a ordenar por texto (DD/MM/YYYY) e o dia 04 aparece antes do dia 05.
 */

const fs   = require('fs')
const path = require('path')

const ROOT  = path.join(__dirname, '../../..')
const VIEWS = path.join(ROOT, 'views', 'financeiro')

// ─── dashboard.js ────────────────────────────────────────────────────────────

describe('dashboard.js — commonConfig do DataTables', () => {
  const src = fs.readFileSync(path.join(ROOT, 'public', 'dashboard.js'), 'utf8')

  test('contém ordering: false no commonConfig', () => {
    expect(src).toMatch(/ordering\s*:\s*false/)
  })

  test('não inicializa DataTables com ordering habilitado (sem ordering: true)', () => {
    expect(src).not.toMatch(/ordering\s*:\s*true/)
  })

  test('usa retrieve: true para evitar reinicialização duplicada', () => {
    expect(src).toMatch(/retrieve\s*:\s*true/)
  })

  test('NÃO inicializa tableCategorias (tabela Alpine.js no cadastro/financeiro — conflito DataTables + x-for)', () => {
    // tableCategorias em financeiro.ejs é gerenciada por Alpine.js (x-for).
    // DataTables + Alpine.js no mesmo elemento causam: paginação incorreta após
    // atualizações reativas, dataTables_wrapper indevido e erros no console.
    expect(src).not.toMatch(/\$\('#tableCategorias'\)\.DataTable/)
  })
})

// ─── Views financeiras ────────────────────────────────────────────────────────

const TABELAS = [
  { view: 'contas-variaveis.ejs', tabela: 'tableContasVariaveis' },
  { view: 'contas-fixas.ejs',     tabela: 'tableContasFixas'     },
  { view: 'contas-bancarias.ejs', tabela: 'tableMovimentacoes'   },
]

describe.each(TABELAS)('$view — inicialização do DataTable', ({ view, tabela }) => {
  let src

  beforeAll(() => {
    src = fs.readFileSync(path.join(VIEWS, view), 'utf8')
  })

  test('usa retrieve: true para recuperar instância do dashboard.js', () => {
    // Extrai a linha que inicializa a tabela específica
    const regex = new RegExp(`\\$\\('#${tabela}'\\)\\.DataTable\\([^)]*\\)`)
    const match = src.match(regex)
    expect(match).not.toBeNull()
    expect(match[0]).toContain('retrieve: true')
  })

  test('não usa destroy: true (sobrescreve config e perde ordering: false)', () => {
    // destroy: true na inicialização da tabela específica destruiria a config do dashboard.js
    const regex = new RegExp(`\\$\\('#${tabela}'\\)\\.DataTable\\([^)]*destroy[^)]*\\)`)
    expect(src).not.toMatch(regex)
  })

  test('não define ordering diretamente na view (deve vir só do dashboard.js)', () => {
    // A view não deve ter sua própria config de ordering — isso é responsabilidade do dashboard.js
    const regex = new RegExp(`\\$\\('#${tabela}'\\)\\.DataTable\\([^)]*ordering[^)]*\\)`)
    expect(src).not.toMatch(regex)
  })
})
