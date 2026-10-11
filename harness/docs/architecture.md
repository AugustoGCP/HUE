# Arquitetura — Mapa de Camadas e Decisões

> Preencha com o mapa real do projeto. O exemplo abaixo usa um stack típico Express + Prisma — adapte à stack real.

## Camadas

```
routes/        -> so validacao de shape de entrada (params/query/body existem?) e delegacao. Zero logica de negocio.
controllers/   -> ponte entre HTTP e dominio: chama services, monta a resposta HTTP (status, headers, JSON/HTML).
services/      -> toda regra de negocio. Unica camada que fala com o ORM/banco.
views/         -> renderizacao. Scriptlets so para formatacao (datas, moeda), nunca calculo de dominio.
public/js/     -> logica client-side extraida para ser testavel fora do browser (jsdom).
```

Regra de dependência: uma camada só pode chamar a camada imediatamente abaixo. `routes` nunca chama `services` direto sem passar por `controllers` (em projetos mais simples, controller pode ser o próprio handler da rota, mas a separação lógica continua existindo).

## Decisões arquiteturais (ADR-lite)

Cada decisão: contexto → decisão → consequência. Adicione uma entrada nova sempre que uma escolha estrutural não for óbvia a partir do código.

### ADR-001 — [Nome da decisão]

**Contexto:** [...]
**Decisão:** [...]
**Consequência:** [...]

### ADR-002 — [Nome da decisão]

**Contexto:** [...]
**Decisão:** [...]
**Consequência:** [...]

---

## Como manter este arquivo vivo

- Atualize quando uma spec (`specs/<feature>/design.md`) introduzir um padrão novo que vale para o projeto todo, não só para aquela feature.
- Não duplique aqui o que já está em `specs/constitution/README.md` (princípios inegociáveis) — este arquivo é sobre *como* as camadas conversam, a constituição é sobre *o que nunca pode ser violado*.
