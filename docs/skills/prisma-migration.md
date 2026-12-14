# Skill — Alterar o schema e criar migration (Prisma)

Quando: `design.md` da spec define mudança de modelo de dados.

## Passo a passo

1. Editar `prisma/schema.prisma`.
2. `npx prisma migrate dev --name <nome-descritivo-curto>` — nunca editar uma migration já aplicada manualmente.
3. `npx prisma generate` (geralmente automático pelo `migrate dev`, mas confirme se o client não atualizou).
4. Revisar o SQL gerado em `prisma/migrations/<timestamp>_<nome>/migration.sql` antes de seguir — principalmente em:
   - Colunas novas `NOT NULL` sem `@default` em tabela com dados existentes → precisa de valor default ou será preenchida manualmente.
   - `DROP COLUMN` — confirmar que nada em `services/` ainda referencia o campo.
5. Depois que a migration estiver confirmada localmente: `npx prisma migrate deploy` apontando para o banco de homologação, antes de rodar testes de integração/E2E contra ele.
6. Nunca rodar `migrate dev` direto contra produção — produção só recebe `migrate deploy`.

## Checklist antes de considerar pronto

- [ ] Migration tem nome descritivo (não `migration_1`).
- [ ] Campo novo obrigatório em tabela com dados: tem `@default` ou foi tratado com backfill explícito.
- [ ] `migrate deploy` rodado no banco de homologação antes de qualquer teste de integração/E2E que dependa do schema novo.
- [ ] Nenhuma edição manual em arquivo de migration já aplicado.

## Armadilhas comuns

- Esquecer de rodar `migrate deploy` na homologação depois do `migrate dev` local — testes de integração falham com erro de coluna/tabela inexistente, parecendo um bug de código.
- Adicionar `NOT NULL` sem default numa tabela com linhas existentes — a migration falha na aplicação, não na escrita.
- Renomear uma coluna via `DROP` + `ADD` ao invés de `ALTER ... RENAME` — perde os dados existentes da coluna.
