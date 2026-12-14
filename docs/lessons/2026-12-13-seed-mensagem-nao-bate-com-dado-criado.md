# Mensagem de log do seed não bate com o dado realmente criado

- **Data:** 2026-12-13
- **Onde:** `prisma/seed.js`, `tests/e2e/global-setup.js`, `tests/e2e/login.spec.js`

## O que aconteceu

A suíte e2e travava no login (timeout de 30s esperando `/dashboard`) tanto no `global-setup.js` quanto em todos os testes de `login.spec.js`. A causa demorou a aparecer porque o `prisma/seed.js` imprime no console "Usuário padrão: `admin@hue.local` / ***SENHA-REMOVIDA***", mas o código do próprio seed cria o usuário com `email: 'augusto.gcp@tutamail.com'` — a mensagem está desatualizada em relação ao `upsert` real. Os arquivos de teste e2e copiaram o e-mail da mensagem (errada), não do banco.

## Causa raiz

A mensagem de log é um texto solto, desacoplado do dado efetivamente inserido — não foi atualizada quando o e-mail usado no seed mudou. Vira uma "fonte da verdade" acidental e errada para quem lê só o console e nunca confere o banco.

## Regra para não repetir

Mensagens de log de scripts de seed devem interpolar os valores reais inseridos (ex.: `` `Usuário padrão: ${usuario.email}` ``), nunca um texto fixo separado do código que insere. Scripts de teste que precisam de credenciais de seed devem ler de uma única constante compartilhada (ou do próprio resultado do seed), nunca duplicar o valor hardcoded em cada arquivo de teste — `login.spec.js` tem sua própria cópia do e-mail errado, independente do `global-setup.js`, e por isso não foi corrigida junto.

## Referências

`docs/relatorios/relatorio-erros-testes.md` (Causa 3) — `tests/e2e/global-setup.js` já corrigido; `tests/e2e/login.spec.js` ainda pendente.
