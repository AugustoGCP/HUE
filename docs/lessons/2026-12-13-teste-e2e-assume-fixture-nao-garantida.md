# Teste e2e assume uma fixture (banco) que nenhum setup garante

- **Data:** 2026-12-13
- **Onde:** `tests/e2e/compras.spec.js`

## O que aconteceu

3 testes de `compras.spec.js` falhavam com `locator.selectOption: did not find some options` ao tentar selecionar um banco num `<select>` que só tinha a opção de placeholder — timeout de 30s cada.

## Causa raiz

O `beforeAll` de `compras.spec.js` cria mercado e produto temporários, mas nunca cria um banco — assume implicitamente que já existe pelo menos um banco ativo no ambiente de homologação. Como `bancos.spec.js` e `cadastro-financeiro.spec.js` (que rodam antes, em ordem alfabética) criam e **limpam** os próprios bancos de teste, ao chegar a vez de `compras.spec.js` o banco de homologação ficava com zero bancos ativos. O risco já era conhecido por outra parte da suíte: `tests/e2e/saude-diario.spec.js` tem salvaguardas explícitas (`test.skip('Nenhum banco cadastrado no ambiente de homologação')`) exatamente para esse cenário, mas o padrão não foi replicado em `compras.spec.js`.

## Regra para não repetir

Todo spec e2e que depende de uma entidade (banco, categoria, mercado, etc.) deve criar e destruir a sua própria instância em `beforeAll`/`afterAll`, nunca assumir que outro arquivo de teste deixou uma pronta. Se não for possível criar a própria fixture, usar `test.skip()` com uma mensagem clara (como em `saude-diario.spec.js`) em vez de deixar o teste estourar timeout.

## Referências

`docs/relatorios/relatorio-erros-testes.md` (Causa 4).
