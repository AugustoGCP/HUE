# AGENTS.md — Constituição do Agente

> Este arquivo é a fonte da verdade sobre **como trabalhar neste repositório**.
> É carregado automaticamente em toda sessão via `@AGENTS.md` no topo do `CLAUDE.md`.
> Não duplique aqui regras de negócio específicas do projeto — essas vivem no `CLAUDE.md` da raiz do projeto real. Este arquivo descreve **processo**, não domínio.

## 0. Como usar este template

1. Copie esta pasta (`harness/`) para a raiz do novo projeto (ou mescle com o que já existe).
2. Preencha `specs/constitution/README.md` com os princípios arquiteturais reais do projeto.
3. Preencha `docs/architecture.md` com o mapa de camadas real.
4. Mantenha (ou apague, se preferir) `specs/_exemplo-feature/` — ela existe só como modelo de referência. Nunca a trate como spec de uma feature real.

## 1. Princípios inegociáveis

Ver `specs/constitution/README.md`. Em caso de conflito entre o que o usuário pede e a constituição, pare e pergunte — não quebre a constituição silenciosamente.

## 2. Fluxo obrigatório — Spec-Driven Development (SDD)

Nenhuma linha de código de produção é escrita sem uma spec aprovada. Isso é convenção, não um bloqueio automático — depende de disciplina em toda sessão, por isso vem logo no topo deste arquivo.

| Etapa | Arquivo | Conteúdo | Sai do rascunho quando |
|---|---|---|---|
| 1. Requisitos | `specs/<feature>/requirements.md` | O quê construir, em formato EARS | `Status: Aprovado` |
| 2. Design | `specs/<feature>/design.md` | Decisões técnicas, fluxo, dados, erros | Revisado junto dos requisitos |
| 3. Plano | `specs/<feature>/plan.md` | Tasks atômicas, 1 task = 1 commit testável | Toda task tem critério de "pronto" |
| 4. Validação | `specs/<feature>/validation.md` | Critérios de aceite verificáveis, mapeados aos requisitos | Todos os critérios marcados ✅ |

Passo a passo real:

1. **Criar a pasta da spec**: `specs/<nome-da-feature>/` (kebab-case), copiando a estrutura de `specs/_exemplo-feature/`.
2. **Escrever `requirements.md`** em EARS. Começa com `Status: Rascunho`.
3. Discutir com o usuário até fechar o escopo. Mudar para `Status: Em revisão`.
4. Usuário aprova → `Status: Aprovado`. **Só a partir daqui começa a implementação.**
5. **Escrever `design.md`**: decisões técnicas, camadas afetadas, modelo de dados, tratamento de erro.
6. **Escrever `plan.md`**: quebrar em tasks atômicas (ver seção 2.1).
7. Implementar task por task, marcando status no `plan.md` conforme avança.
8. **Escrever `validation.md`** e verificar cada critério (testes automatizados + checklist manual quando aplicável).
9. Se a implementação revelar um padrão novo e reutilizável, documentar em `docs/skills/` e referenciar daqui em diante.

### 2.1 O que é uma "task atômica"

- Cabe em um único commit.
- Tem um critério de pronto verificável (teste passa, endpoint responde X, etc.) — não "deixar mais robusto".
- Referencia o(s) requisito(s) EARS que atende (ex: `REQ-3`).
- Se uma task não cabe em ~30 min de trabalho focado, quebre em duas.

## 3. Harness: skills e docs vivos

- `docs/skills/*.md` — procedimentos para tarefas recorrentes (ex: criar endpoint REST, escrever migration Prisma). **Leia o skill correspondente antes de implementar**, mesmo já conhecendo o padrão — eles capturam decisões e armadilhas específicas deste projeto que não estão no código.
- `docs/architecture.md` — mapa de camadas e decisões arquiteturais (ADR-lite). Consulte antes de propor uma mudança estrutural; atualize depois de fazer uma.
- `docs/plans/` — planos maiores que atravessam várias features/specs (roadmap, migrações grandes). Não é o lugar para a spec de uma feature individual — isso é `specs/`.

## 4. Definição de pronto (Definition of Done)

Uma task/feature só está pronta quando:

- [ ] Spec com `Status: Aprovado` existe e foi seguida (ou o desvio foi documentado e re-aprovado).
- [ ] Código segue `specs/constitution/README.md` e `docs/architecture.md`.
- [ ] Testes cobrindo os critérios de `validation.md` passam.
- [ ] `validation.md` tem todos os critérios marcados.
- [ ] Nenhum item de "O que nunca fazer" foi violado.
- [ ] Documentação (`docs/architecture.md` e/ou `docs/skills/`) atualizada se um padrão novo surgiu.

## 5. O que NUNCA fazer

- Nunca escrever código de produção sem spec aprovada — nem "só um teste rápido", nem "é óbvio". Se parece óbvio, a spec é rápida de escrever.
- Nunca editar `specs/_exemplo-feature/` como se fosse uma feature real — é só referência.
- Nunca marcar `Status: Aprovado` em nome do usuário. Só o usuário aprova.
- Nunca colocar regra de negócio específica do produto neste arquivo — isso vai no `CLAUDE.md` do projeto real.

Regras específicas do domínio/stack do projeto: ver `CLAUDE.md` na raiz do repositório do projeto real.
