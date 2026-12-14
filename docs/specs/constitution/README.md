# Constituição Arquitetural — Princípios Inegociáveis

> Preencha este arquivo com os princípios reais do projeto. Os exemplos abaixo mostram o formato esperado — substitua pelo conteúdo real antes de usar o template em produção.

Cada princípio deve ter: a regra, o porquê, e como aplicá-la. Sem o "porquê", a regra vira dogma e ninguém sabe quando ela pode ter uma exceção legítima.

---

## P1 — [Nome do princípio, ex: "Nenhuma regra de negócio nas rotas"]

**Regra:** [...]
**Por quê:** [...]
**Como aplicar:** [...]
**Exceção conhecida:** [se houver, descreva; senão, "nenhuma"]

## P2 — [ex: "Todo delete é soft delete"]

**Regra:** [...]
**Por quê:** [...]
**Como aplicar:** [...]
**Exceção conhecida:** [...]

## P3 — [ex: "Toda camada de dados passa pelo ORM, nunca SQL solto fora de services"]

**Regra:** [...]
**Por quê:** [...]
**Como aplicar:** [...]
**Exceção conhecida:** [...]

## P4 — [ex: "Segurança: autenticação, CSRF e validação de entrada obrigatórios em toda rota que recebe dados"]

**Regra:** [...]
**Por quê:** [...]
**Como aplicar:** [...]
**Exceção conhecida:** [...]

## P5 — [ex: "Testes obrigatórios: toda funcionalidade nova precisa de teste cobrindo o caminho feliz e pelo menos um caminho de erro"]

**Regra:** [...]
**Por quê:** [...]
**Como aplicar:** [...]
**Exceção conhecida:** [...]

---

## Como adicionar um princípio novo

1. Só adicione aqui o que é **inegociável** — se é "preferência" ou "estilo", isso vai em `docs/skills/`, não aqui.
2. Todo princípio precisa do "por quê" — se você não consegue explicar por quê, provavelmente não é inegociável.
3. Mudanças aqui exigem aprovação explícita do usuário/time — este arquivo não se atualiza silenciosamente durante uma sessão de implementação.
