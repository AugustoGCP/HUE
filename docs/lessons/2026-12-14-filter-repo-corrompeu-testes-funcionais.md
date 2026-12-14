# `git filter-repo --replace-text` trocou a senha também onde ela era funcional

- **Data:** 2026-12-14
- **Onde:** `tests/e2e/global-setup.js`, `login.spec.js`, `bancos.spec.js`, `receitas.spec.js`

## O que aconteceu

Ao reescrever o histórico do git pra remover a senha em texto puro (que estava hardcoded em `prisma/seed.js` e exposta em commits antigos), usei `git filter-repo --replace-text` com uma regra substituindo o literal da senha por `***SENHA-REMOVIDA***` em **todos os blobs de todos os commits**. Isso rodou corretamente — mas a mesma string literal também era usada, **funcionalmente**, em 4 arquivos de teste e2e (`page.fill('#senha', '<senha-literal>')`), que preenchem o campo de senha pra logar de verdade durante os testes. O `filter-repo` reescreveu esses arquivos também, trocando a senha real pelo texto de redação — e os testes e2e passaram a tentar logar com uma senha inválida, quebrando o `global-setup.js` (trava toda a suíte) e os testes de login.

## Causa raiz

`--replace-text` do `git filter-repo` não distingue "essa string é um segredo a esconder" de "essa string é um valor funcional usado em código" — ele troca **todas as ocorrências literais**, em qualquer arquivo, de qualquer tipo. Antes de rodar, não foi feito um `grep` prévio por todas as ocorrências do valor em TODO o repositório (só se pensou no arquivo de origem do vazamento, `prisma/seed.js`).

## Regra para não repetir

Antes de usar `git filter-repo --replace-text` (ou qualquer reescrita de histórico que troque um valor literal), **rodar `grep -rn "<valor>" .` no working tree inteiro primeiro** e revisar cada ocorrência — não assumir que o valor só existe no arquivo onde o vazamento foi originalmente encontrado. Se o valor também for usado funcionalmente em outro lugar (testes, fixtures, scripts), esse uso precisa ser corrigido para ler de variável de ambiente (ou outro mecanismo não-hardcoded) **antes** da reescrita — senão a reescrita quebra esse código, exatamente como aconteceu aqui.

## Referências

Corrigido lendo `SEED_SENHA` do ambiente nos 4 arquivos afetados, mesma convenção usada em `prisma/seed.js` (ver `docs/lessons/2026-12-13-seed-mensagem-nao-bate-com-dado-criado.md`).
