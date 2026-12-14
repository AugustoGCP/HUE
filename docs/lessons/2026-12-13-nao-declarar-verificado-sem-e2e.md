# Declarar mudança "verificada" sem rodar e2e

- **Data:** 2026-12-13
- **Onde:** processo de verificação após os fixes de segurança; skill `tdd-swarm`

## O que aconteceu

Depois de aplicar correções em vários módulos, só as camadas unit (649 testes) e integração (149 testes) foram rodadas, e isso foi comunicado como "verificado". O usuário teve que apontar que faltava rodar e2e. Ao rodar, apareceu uma regressão real (ver [[2026-12-13-csrf-middleware-sem-atualizar-frontend]]) que nenhuma das duas camadas anteriores detectou.

## Causa raiz

Unit e integração mockam o Prisma e testam rotas/serviços em isolamento; eles não exercitam o JavaScript client-side nem o render real das views no navegador. Uma mudança de contrato (CSRF agora obrigatório numa rota) só quebra visivelmente quando o fluxo completo (clique → fetch → resposta → toast) é exercitado — exatamente o que o e2e cobre e as outras camadas não.

## Regra para não repetir

Nunca declarar uma mudança "verificada" ou "pronta" sem rodar a suíte **e2e** quando ela existir no projeto, mesmo que unit/integração estejam 100% verdes. Isso foi incorporado como passo obrigatório (Passo 7) na skill `tdd-swarm`.

## Referências

Skill `tdd-swarm` (`SKILL.md`, Passo 7 — Portão E2E obrigatório); `docs/relatorios/relatorio-erros-testes.md`.
