# `.trim()` sem validar tipo derruba o processo inteiro (DoS)

- **Data:** 2026-12-13
- **Onde:** `controllers/bancos.controller.js`, `categorias.controller.js`, `mercados.controller.js`, `produtos.controller.js`, `receitas.controller.js`

## O que aconteceu

Um pentest confirmou que enviar `nome` como array/objeto/número no corpo da requisição (em vez de string) derrubava o servidor Node inteiro com uma única requisição — um DoS trivial.

## Causa raiz

Os controllers faziam `(req.body.nome || '').trim()` **fora** do bloco `try/catch`, assumindo implicitamente que o campo sempre seria string ou vazio. Quando o valor é um objeto/array/número, `.trim()` não existe nesse tipo e lança `TypeError`; como a função é `async` e o erro escapa do try, vira uma unhandled rejection que mata o processo.

## Regra para não repetir

Toda leitura de campo de texto vindo de `req.body` deve passar por um helper que valida o tipo antes de chamar métodos de string (ver `lib/http-fields.js` → `requireString`), e essa chamada deve estar **dentro** do `try/catch` do controller — nunca antes dele. Isso vale para qualquer input externo (body, query, params), não só nome/descrição.

## Referências

`lib/http-fields.js`; `pentest-swarm-results/20261212-165814-hue-localhost/_consolidado.md` (achado A1 — Alta).
