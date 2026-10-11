# Validation — Exportação de extrato em CSV (exemplo)

> Referência de formato. Todo requisito de `requirements.md` precisa aparecer aqui com uma forma concreta de verificação.

| Requisito | Critério de aceite | Como verificar | Status |
|---|---|---|---|
| REQ-1 | Arquivo gerado é UTF-8 com BOM, separador `;` | `tests/unit/financeiro/exportacao.test.js` — abre o buffer gerado e confere os 3 primeiros bytes (`EF BB BF`) e que `;` separa os campos | Pendente |
| REQ-2 | Clicar em "Exportar CSV" baixa um arquivo com as movimentações do período filtrado | `tests/e2e/exportacao-csv.spec.js` — filtra período, clica exportar, intercepta download, confere nº de linhas = nº de movimentações visíveis | Pendente |
| REQ-3 | Botão desabilitado + spinner durante a exportação | Mesmo teste E2E acima — asserta `disabled` no botão entre o clique e a resolução do download | Pendente |
| REQ-4 | Período sem movimentações → toast, sem arquivo | `tests/e2e/exportacao-csv.spec.js` — filtra período vazio, confere toast visível e nenhum evento de download disparado | Pendente |
| REQ-5 | Checkbox "saldo acumulado" adiciona coluna extra | `tests/unit/financeiro/exportacao.test.js` — com `saldoAcumulado: true`, confere coluna extra e valores corretos de saldo corrente | Pendente |

## Checklist manual (quando aplicável)

- [ ] Abrir o CSV exportado no Excel pt-BR e confirmar que acentos e separador decimal aparecem corretos.
- [ ] Exportar um período com mais de 1000 movimentações e confirmar que não há timeout perceptível.

## Critério de fechamento da feature

Todas as linhas acima marcadas como verificadas + checklist manual concluído = `plan.md` pode ser arquivado e a feature é considerada entregue.
