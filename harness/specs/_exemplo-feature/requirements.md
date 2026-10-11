# Requirements — Exportação de extrato em CSV (exemplo)

> Esta pasta é um EXEMPLO de referência. Não é uma feature real — não implemente isto, use apenas como modelo de formato.

**Status:** Aprovado
**Feature:** `_exemplo-feature`
**Autor da spec:** Claude (modelo) — revisão: usuário

## Contexto

Exemplo ilustrativo: o usuário quer exportar as movimentações de um banco, num período, para um arquivo CSV, a partir da tela de Contas Bancárias.

## Requisitos (formato EARS)

EARS usa 5 padrões de frase. Cada requisito abaixo usa um deles — mantenha essa disciplina em specs reais, ela elimina ambiguidade.

**REQ-1 (Ubíquo — sempre verdadeiro)**
O SISTEMA DEVE gerar o arquivo CSV com separador `;` e codificação UTF-8 com BOM, para abrir corretamente no Excel em pt-BR.

**REQ-2 (Orientado a evento — QUANDO)**
QUANDO o usuário clicar em "Exportar CSV" na tela de movimentações, O SISTEMA DEVE gerar e baixar um arquivo contendo todas as movimentações visíveis no filtro de período atual.

**REQ-3 (Orientado a estado — ENQUANTO)**
ENQUANTO a exportação estiver em andamento, O SISTEMA DEVE desabilitar o botão "Exportar CSV" e mostrar um spinner, para evitar cliques duplicados.

**REQ-4 (Comportamento indesejado — SE/ENTÃO)**
SE não houver nenhuma movimentação no período filtrado, ENTÃO O SISTEMA DEVE mostrar um toast informando "Nada para exportar" e não gerar arquivo.

**REQ-5 (Feature opcional — ONDE)**
ONDE o usuário tiver marcado "incluir saldo acumulado", O SISTEMA DEVE adicionar uma coluna extra com o saldo corrente após cada movimentação.

## Fora de escopo

- Exportar para outros formatos (PDF, XLSX) — não faz parte desta spec.
- Agendamento de exportação recorrente — feature separada, se necessário.

## Status

- [x] Rascunho
- [x] Em revisão
- [x] Aprovado ← estado atual
