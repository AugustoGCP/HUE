@AGENTS.md

# Harness Template — Spec-Driven Development

Este arquivo é lido automaticamente pelo Claude Code no início de toda sessão (convenção `CLAUDE.md`). A primeira linha (`@AGENTS.md`) importa a constituição do agente — é lá que fica o processo obrigatório de trabalho. Este arquivo aqui é o manual de uso do template em si.

> **Por que `AGENTS.md` + `CLAUDE.md` separados?** `AGENTS.md` é o formato padrão entre ferramentas de agente (Claude Code, Codex, Cursor, etc.) e pode ser reaproveitado fora do Claude Code. `CLAUDE.md` é o ponto de entrada que o Claude Code carrega automaticamente, então ele só importa o `AGENTS.md` e guarda instruções específicas de uso do template. Se o projeto real já tem um `CLAUDE.md` de domínio (stack, regras de negócio, etc.), mantenha os dois: este arquivo fica na raiz do template, o `CLAUDE.md` de domínio fica na raiz do projeto — o Claude Code concatena ambos.

## O que é isto

Um scaffold para Spec-Driven Development (SDD): toda feature nasce como uma spec (requisitos → design → plano → validação) antes de existir como código. É reforçado por convenção (`AGENTS.md`, lido toda sessão), não por um bloqueio automático.

## Estrutura

Este template vive direto em `docs/`, na raiz do projeto — sem pasta wrapper própria.

```
docs/
├── AGENTS.md                          ← constituição principal (lida toda sessão)
├── CLAUDE.md                          ← este arquivo — como usar o template
├── architecture.md                    ← mapa de camadas e decisões
├── plans/                             ← planos maiores (roadmap, migrações)
├── skills/
│   ├── endpoint-rest.md
│   ├── escrever-testes.md
│   ├── prisma-migration.md
│   └── tratar-erros.md
├── lessons/                           ← erros já encontrados e suas causas raiz (documentação obrigatória — ver AGENTS.md §5)
└── specs/
    ├── constitution/README.md         ← princípios arquiteturais inegociáveis
    └── _exemplo-feature/
        ├── requirements.md            ← o quê construir (formato EARS)
        ├── design.md                  ← decisões técnicas e fluxo
        ├── plan.md                    ← tasks atômicas com status
        └── validation.md              ← critérios de aceite verificáveis
```

## Bootstrap num projeto novo

1. Copie o conteúdo de `docs/` (deste template) para a raiz do projeto novo.
2. Preencha `specs/constitution/README.md` com os princípios reais do projeto (arquitetura, stack, regras inegociáveis).
3. Preencha `docs/architecture.md` com o mapa de camadas real.
4. Ajuste `docs/skills/*.md` para os padrões reais do stack (os quatro incluídos são exemplos para um stack tipo Express + Prisma — adapte ou troque).
5. Mantenha `specs/_exemplo-feature/` como referência permanente (recomendado) ou apague depois de ler — mas nunca a trate como uma feature real.
6. `docs/lessons/` começa com o template em `lessons/README.md`; preencha conforme erros reais forem encontrados.

## Como criar uma feature nova

1. `specs/<nome-da-feature>/` — crie a pasta, copie os 4 arquivos de `_exemplo-feature/` como esqueleto.
2. Escreva `requirements.md` em EARS, com `Status: Rascunho`.
3. Negocie o escopo com o usuário. Quando fechado: `Status: Aprovado`.
4. Escreva `design.md` e `plan.md`.
5. Implemente task por task do `plan.md`.
6. Preencha `validation.md` e confira cada critério.

Detalhes completos do fluxo: ver `AGENTS.md`.

## FAQ

**E se eu só quiser corrigir um bug de uma linha?**
Bugs ainda merecem uma spec curta — `requirements.md` pode ter um único requisito EARS ("SE X ENTÃO O SISTEMA DEVE Y") e `plan.md` uma única task. O custo é baixo, o rastro vale a pena.

**Isso não vai me deixar mais lento?**
Para mudanças triviais de doc, não. Para código, sim, de propósito: o custo de escrever 10 linhas de spec é menor que o custo de descobrir depois que a feature resolveu o problema errado.
