# Design — Exportação de extrato em CSV (exemplo)

> Referência de formato. Ver nota em `requirements.md`.

## Decisão de arquitetura

Segue o padrão de camadas do projeto: rota → controller → service. Nenhuma lógica de formatação de CSV na view ou na rota.

```
GET /financeiro/contas-bancarias/:bancoId/exportar?inicio=YYYY-MM-DD&fim=YYYY-MM-DD&saldoAcumulado=true
        |
        v
routes/financeiro.js        -- so valida presenca de params, delega
        |
        v
controllers/financeiro.controller.js  -- chama o service, define headers de download
        |
        v
services/exportacao.service.js        -- busca movimentacoes, monta linhas, calcula saldo acumulado (REQ-5)
```

## Fluxo (REQ-2, REQ-3, REQ-4)

1. Usuário clica "Exportar CSV" (botão com `x-data` Alpine, estado `exportando: false`).
2. Frontend desabilita botão + mostra spinner (REQ-3) via `exportando = true`.
3. `fetch` para o endpoint acima.
4. Se resposta vier vazia (204) → toast "Nada para exportar" (REQ-4), `exportando = false`, sem download.
5. Se houver dados → `blob` da resposta, cria link temporário, dispara download, `exportando = false`.

## Dados

`exportacao.service.js` reaproveita a mesma query de `movimentacoes.service.js` (filtro por banco + período), sem duplicar lógica de busca — só adiciona a camada de formatação CSV.

Saldo acumulado (REQ-5): soma incremental sobre as movimentações já ordenadas por data ascendente (não reaproveita `novoSaldo` da API de lançamento, pois aqui é um cálculo de relatório histórico, não de efeito colateral de uma mutação).

## Tratamento de erro

- Banco inexistente/não pertence ao usuário → 404 antes de chegar no service de exportação.
- Período inválido (`fim < inicio`) → 400 com mensagem clara, validado no controller.
- Nenhuma movimentação → não é erro, é o caminho do REQ-4 (resposta vazia, não exceção).

## Alternativas consideradas

- **Gerar CSV no frontend (a partir dos dados já na tabela DataTable):** rejeitado — a tabela é paginada, o export precisa de todas as linhas do período, não só da página atual.
- **Enviar por e-mail em vez de download direto:** fora de escopo desta spec (ver "Fora de escopo" em `requirements.md`).
