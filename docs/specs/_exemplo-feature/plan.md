# Plan — Exportação de extrato em CSV (exemplo)

> Referência de formato. Cada task referencia o(s) requisito(s) que atende e tem critério de pronto verificável.

| # | Task | Requisitos | Status | Critério de pronto |
|---|------|-----------|--------|---------------------|
| 1 | Criar `services/exportacao.service.js` com `gerarCSV(bancoId, inicio, fim, { saldoAcumulado })` | REQ-1, REQ-5 | Pendente | Teste unitário: dado um array de movimentações mock, retorna string CSV com `;`, BOM, e coluna de saldo quando `saldoAcumulado: true` |
| 2 | Adicionar rota `GET /financeiro/contas-bancarias/:bancoId/exportar` em `routes/financeiro.js` | REQ-2 | Pendente | Rota só valida params e delega ao controller — sem lógica de negócio |
| 3 | Controller define headers (`Content-Type: text/csv`, `Content-Disposition: attachment`) e chama o service | REQ-2 | Pendente | Requisição manual (curl/Postman) baixa um `.csv` válido |
| 4 | Tratar caso "sem movimentações" retornando 204 | REQ-4 | Pendente | Teste de integração: período sem dados → 204, sem corpo |
| 5 | Botão "Exportar CSV" na view com estado Alpine `exportando` | REQ-2, REQ-3 | Pendente | Teste E2E (Playwright): clicar no botão desabilita-o durante a chamada e reabilita depois |
| 6 | Toast "Nada para exportar" no caminho 204 | REQ-4 | Pendente | Teste E2E: período vazio → toast aparece, nenhum download é disparado |
| 7 | Checkbox "incluir saldo acumulado" ligado ao parâmetro `saldoAcumulado` | REQ-5 | Pendente | Teste E2E: marcar checkbox → CSV baixado contém coluna extra |

Legenda de status sugerida: Pendente · Em andamento · Concluída · Bloqueada (descrever o motivo ao lado quando usar)
