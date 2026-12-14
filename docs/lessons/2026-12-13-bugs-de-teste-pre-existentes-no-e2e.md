# Dois bugs independentes nos próprios arquivos de teste e2e

- **Data:** 2026-12-13
- **Onde:** `tests/e2e/cadastro-financeiro.spec.js`

## O que aconteceu

Dois testes falhavam por bugs no próprio código de teste, não na aplicação:

1. **Cleanup quebrado** (linha ~217): dentro do callback de `page.evaluate(async (...) => { ... })` havia uma chamada acidental a `page.evaluate` — o objeto Node-side `page` não existe dentro do contexto do navegador, gerando `ReferenceError: page is not defined`. Todas as asserções funcionais do teste passavam; só a limpeza (exclusão da categoria de teste) quebrava depois.
2. **Seletor ambíguo** (teste "cria cartão e aparece na tabela"): o teste usava `page.fill('input[x-model="nome"]', nome)`, mas esse atributo é genérico e usado em várias abas da mesma página (Bancos, Categorias, Cartões — todas renderizadas simultaneamente no DOM, só ocultas por abas Bootstrap). O seletor resolvia para 4 elementos; o Playwright pegava o primeiro (oculto), que nunca ficava visível, estourando o timeout de 30s.

## Causa raiz

(1) Copiar/colar ou digitar `page.evaluate` por engano dentro do próprio callback assíncrono sem revisar que `page` não existe nesse escopo. (2) Usar um seletor de atributo genérico (`x-model="nome"`) sem escopar ao formulário/modal correto, numa página onde várias abas Alpine.js coexistem no mesmo DOM.

## Regra para não repetir

Seletores em testes e2e de páginas com múltiplas abas/formulários no mesmo DOM devem sempre ser escopados ao container do formulário ativo (ex.: `#formCartao input[x-model="nome"]`), nunca um seletor de atributo genérico solto. Blocos de cleanup em testes devem ser revisados com a mesma atenção que as asserções principais — um cleanup quebrado mascara o resultado real do teste.

## Referências

`docs/relatorios/relatorio-erros-testes.md` (Causas 5 e 6).
