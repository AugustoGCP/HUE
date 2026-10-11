/**
 * Testes de contrato — View de Cartões de Crédito
 *
 * Garante que:
 *  1. O CSRF token é lido do meta tag, não de variável EJS ou body
 *  2. Fetch POST usa X-CSRF-Token no header (não _csrf no body)
 *  3. Fetch DELETE usa X-CSRF-Token no header (não body)
 *  4. O card HTML tem a class fatura-valor (necessária para atualização dinâmica)
 *  5. O onclick dos cards chama selecionarCartao com dataset, não literal EJS
 *  6. A função selecionarCartao exibe o painel e chama carregarLancamentos
 *
 * Contexto: bugs encontrados na implementação inicial:
 *  - CSRF enviado como _csrf no body → resultava em 403 Forbidden em todas as mutations
 *  - DELETE enviava body com CSRF em vez de header → também 403
 *  - fatura-valor class ausente no HTML → atualização dinâmica da fatura não funcionava
 *  - onclick inline usava interpolação EJS direta com aspas → quebrava com nomes com apóstrofo
 */

const fs   = require('fs')
const path = require('path')

const SRC = fs.readFileSync(
  path.join(__dirname, '../../..', 'views', 'financeiro', 'cartoes.ejs'),
  'utf8'
)

// ─── CSRF ────────────────────────────────────────────────────────────────────

describe('cartoes.ejs — CSRF token', () => {
  test('lê CSRF do meta tag (não de variável EJS)', () => {
    expect(SRC).toMatch(/document\.querySelector\(['"]meta\[name=.csrf-token.\]['"]\)\.content/)
  })

  test('NÃO usa _csrf em variável EJS como fonte do token', () => {
    // A string 'typeof _csrf' indica que o CSRF vem de interpolação EJS — errado
    expect(SRC).not.toMatch(/typeof _csrf/)
  })

  test('NÃO envia _csrf dentro do JSON body do POST', () => {
    // O body nunca deve ter _csrf — deve ir no header
    expect(SRC).not.toMatch(/_csrf\s*:\s*csrf/)
    expect(SRC).not.toMatch(/_csrf\s*:\s*CSRF_TOKEN/)
  })
})

// ─── Fetch POST ──────────────────────────────────────────────────────────────

describe('cartoes.ejs — fetch POST de lançamento', () => {
  test('envia X-CSRF-Token no header', () => {
    expect(SRC).toMatch(/'X-CSRF-Token'\s*:\s*csrf/)
  })

  test('usa method POST para adicionar lançamento', () => {
    expect(SRC).toMatch(/method\s*:\s*['"]POST['"]/)
  })

  test('URL correta para criar lançamento', () => {
    expect(SRC).toMatch(/\/financeiro\/api\/cartoes\/.+\/lancamentos/)
  })
})

// ─── Fetch DELETE ────────────────────────────────────────────────────────────

describe('cartoes.ejs — fetch DELETE de lançamento', () => {
  test('envia X-CSRF-Token no header (não no body)', () => {
    // O DELETE deve ter X-CSRF-Token no header
    expect(SRC).toMatch(/method\s*:\s*['"]DELETE['"][\s\S]{0,200}'X-CSRF-Token'\s*:\s*csrf/)
  })

  test('NÃO envia body no DELETE', () => {
    // DELETE não deve ter body: JSON.stringify(...)
    // Verifica que após method DELETE não há body: JSON.stringify dentro do mesmo fetch
    const deleteBlock = SRC.match(/method\s*:\s*['"]DELETE['"][\s\S]{0,300}?\}[\s\S]{0,50}?\)/)
    if (deleteBlock) {
      expect(deleteBlock[0]).not.toMatch(/body\s*:\s*JSON\.stringify/)
    }
  })

  test('URL correta para remover lançamento', () => {
    expect(SRC).toMatch(/\/financeiro\/api\/cartoes\/lancamentos\//)
  })
})

// ─── HTML do card ─────────────────────────────────────────────────────────────

describe('cartoes.ejs — estrutura HTML dos cards', () => {
  test('card tem class fatura-valor (necessária para atualização dinâmica)', () => {
    expect(SRC).toMatch(/class="fatura-valor/)
  })

  test('card usa data-cartao-id e data-cartao-nome como dataset', () => {
    expect(SRC).toMatch(/data-cartao-id=/)
    expect(SRC).toMatch(/data-cartao-nome=/)
  })

  test('não usa onclick inline — usa addEventListener para cumprir CSP script-src-attr none', () => {
    // CSP tem script-src-attr 'none': inline event handlers são bloqueados
    // O handler deve ser registrado via addEventListener, usando dataset do elemento
    expect(SRC).not.toMatch(/onclick="selecionarCartao/)
    expect(SRC).toMatch(/addEventListener\('click'/)
    expect(SRC).toMatch(/dataset\.cartaoNome/)
  })
})

// ─── Painel e interatividade ──────────────────────────────────────────────────

describe('cartoes.ejs — interatividade', () => {
  test('função selecionarCartao está definida', () => {
    expect(SRC).toMatch(/function selecionarCartao/)
  })

  test('selecionarCartao exibe o painel de lançamentos', () => {
    expect(SRC).toMatch(/painelLancamentos.*style.*display|display.*painelLancamentos/)
  })

  test('selecionarCartao chama carregarLancamentos', () => {
    expect(SRC).toMatch(/carregarLancamentos\(/)
  })

  test('função carregarLancamentos está definida', () => {
    expect(SRC).toMatch(/async function carregarLancamentos/)
  })

  test('modal de novo lançamento usa data-bs-toggle', () => {
    expect(SRC).toMatch(/data-bs-toggle="modal"[\s\S]{0,100}modalNovoLancamento/)
  })
})
