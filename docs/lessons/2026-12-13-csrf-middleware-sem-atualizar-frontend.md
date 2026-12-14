# CSRF adicionado no backend sem atualizar os fetch() do frontend

- **Data:** 2026-12-13
- **Onde:** `routes/financeiro.js`, `views/financeiro/contas-bancarias.ejs`

## O que aconteceu

Um pentest apontou 3 rotas de mutação sem `csrfMiddleware` (`POST .../receitas/:id/lancar`, `PUT .../contas-bancarias/:id/conciliar`, `DELETE .../movimentacoes/:id`). O fix adicionou o middleware nas 3 rotas e foi validado por teste de integração (passou). Só depois, ao rodar a suíte **e2e**, 5 testes de `contas-bancarias.spec.js` começaram a falhar: toast de erro (403) em vez de sucesso ao clicar em "Confirmar Lançamento" / "Confirmar Conciliação".

## Causa raiz

Os 3 `fetch()` correspondentes em `views/financeiro/contas-bancarias.ejs` nunca enviavam o header `X-CSRF-Token` — não precisavam, pois essas rotas não exigiam CSRF antes do fix. O teste de integração não pegou isso porque não exercita o JavaScript client-side da view, só a rota em isolamento. Proteção de CSRF foi tratada mentalmente como "mudança só de backend", mas toda rota protegida tem um lado cliente que precisa enviar o token — e isso não foi auditado antes de declarar o fix completo.

## Regra para não repetir

Sempre que adicionar `csrfMiddleware` a uma rota que já existia sem ele: `grep` por todos os `fetch()`/XHR no projeto que chamam aquela URL e confirmar que enviam `X-CSRF-Token` (ou o helper `csrfHeader()` já usado em `views/cadastro/financeiro.ejs`) antes de considerar o fix pronto. Rodar a suíte **e2e**, não só integração, antes de declarar qualquer mudança em rota protegida por CSRF como verificada.

## Referências

`docs/relatorios/relatorio-erros-testes.md` (Causa 1). Ver também [[2026-12-13-nao-declarar-verificado-sem-e2e]].
