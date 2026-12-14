# Relatório de Erros de Teste — HUE

- **Data:** 2026-12-13
- **Contexto:** execução das 3 camadas de teste após os fixes de segurança do pentest (lotes A1, C1, M1, M2, M3, M4, M5, M8).
- **Logs brutos (mesmo diretório):** `_e2e_raw.log`, `_unit_raw.log`, `_int_raw.log`

## Resumo por camada

| Camada | Comando | Resultado |
|---|---|---|
| Unit | `npm run test:unit` | 649 passam / **10 falham** / 659 total |
| Integração | `npm run test:integration` | **149/149 passam** |
| E2E (Playwright) | `npx playwright test` | **96 passam / 15 falham / 3 skip** / 114 total |

---

## E2E — 15 falhas, 6 causas raiz distintas

### CAUSA 1 — [REGRESSÃO REAL, causada pelo fix M4] CSRF adicionado no backend, mas 3 fetches do frontend não enviam o token — 5 testes afetados

**Testes afetados:** todos os 5 de `contas-bancarias.spec.js` (linhas 127, 178, 194, 231, 274).

**Sintoma:** toast de erro (classe `text-bg-danger`) em vez de sucesso ao clicar em "Confirmar Lançamento" (lançar receita) ou "Confirmar Conciliação".

```
Expected pattern: /text-bg-success/
Received string:  "toast ... text-bg-danger ..."
```

**Causa raiz:** no lote M4 do pentest, foi adicionado `csrfMiddleware` a 3 rotas de `routes/financeiro.js` (`POST .../receitas/:id/lancar`, `PUT .../contas-bancarias/:id/conciliar`, `DELETE .../movimentacoes/:id`) para fechar o gap de CSRF reportado no pentest. Isso foi correto no backend e confirmado por teste de integração (`csrf-financeiro.test.js`). Porém o trabalho ficou incompleto: os 3 `fetch()` correspondentes em `views/financeiro/contas-bancarias.ejs` nunca enviavam o header `X-CSRF-Token` (não precisavam, pois essas rotas não exigiam CSRF antes). Agora o backend rejeita com 403 e o frontend mostra o erro.

Confirmado comparando com o padrão já usado em `views/cadastro/financeiro.ejs` (rotas que sempre exigiram CSRF):

```js
function csrfHeader() {
  return { "X-CSRF-Token": document.querySelector("meta[name=csrf-token]").content }
}
// uso: headers: { "Content-Type": "application/json", ...csrfHeader() }
```

`views/financeiro/contas-bancarias.ejs` não tem esse helper nem envia o header em nenhum dos 3 fetches (lançar receita, conciliar, excluir movimentação).

**Correção sugerida (não aplicada — fora do escopo pedido desta rodada):** adicionar o helper `csrfHeader()` em `views/financeiro/contas-bancarias.ejs` e incluí-lo nos headers dos 3 fetches citados.

---

### CAUSA 2 — [PRÉ-EXISTENTE, mudança de comportamento esperada pelo fix M5] Teste de login espera a mensagem antiga de tentativas restantes — 1 teste afetado

**Teste afetado:** `login.spec.js:82` — login com senha errada decrementa tentativas restantes.

**Sintoma:**

```
Expected pattern: /tentativa/i
Received string:  "E-mail ou senha inválidos."
```

**Causa raiz:** no lote M5 do pentest, foi removido de propósito o sufixo "N tentativa(s) restante(s)" da mensagem de erro de login (vazava enumeração de e-mail por mensagem). O teste ainda espera o texto antigo (vulnerável). Não é bug — é o teste que ficou desatualizado pela correção de segurança intencional.

**Ação sugerida:** atualizar a asserção do teste para checar a mensagem genérica (ex.: `/inválid/i`) em vez de `/tentativa/i`.

---

### CAUSA 3 — [PRÉ-EXISTENTE, sem relação com o pentest] login.spec.js usa e-mail que não existe no seed — 4 testes afetados

**Testes afetados:** `login.spec.js:82, 93, 101, 190, 196` (5 ocorrências — 4 somente por este motivo; a de 82 também carrega a Causa 2).

**Sintoma:** login nunca redireciona para `/dashboard` (timeout de 30s ou permanece em `/login`).

**Causa raiz:** `login.spec.js` usa hardcoded `admin@hue.local` / `***SENHA-REMOVIDA***` em todos os seus testes, mas o `prisma/seed.js` real cria o usuário com e-mail `augusto.gcp@tutamail.com` (a mensagem de console do seed, que imprime "Usuário padrão: admin@hue.local", está desatualizada em relação ao que o código realmente faz). Esse mesmo bug já havia travado `tests/e2e/global-setup.js` antes desta sessão — foi corrigido ali (trocado para o e-mail real) para destravar a suíte inteira, mas `login.spec.js` tem sua própria cópia hardcoded do e-mail errado, independente do `global-setup.js`, e não foi tocada.

**Correção sugerida:** trocar `admin@hue.local` por `augusto.gcp@tutamail.com` em `tests/e2e/login.spec.js` (mesma correção já aplicada no `global-setup.js`).

---

### CAUSA 4 — [PRÉ-EXISTENTE, lacuna de fixture] compras.spec.js depende de um banco pré-existente que não é garantido — 3 testes afetados

**Testes afetados:** `compras.spec.js:105, 143, 179` (lança uma nova compra, editar item no modal, ver itens).

**Sintoma:**

```
locator.selectOption: did not find some options  (select de banco, index:1)
```

ou timeout esperando uma linha de compra que nunca foi criada (cascata do teste 105).

**Causa raiz:** o `beforeAll` de `compras.spec.js` cria mercado e produto temporários, mas nunca cria um banco — assume que já existe pelo menos um banco ativo no ambiente. Como os testes de `bancos.spec.js` e `cadastro-financeiro.spec.js` (que rodam antes, em ordem alfabética) criam e limpam (deletam) os próprios bancos de teste, ao chegar a vez de `compras.spec.js` o banco de homologação fica com zero bancos ativos, e o select de banco no modal de compra (populado via Alpine a partir de `window.__hue.bancos`) fica só com a opção de placeholder.

Evidência de que isto é conhecido e pré-existente: `tests/e2e/saude-diario.spec.js` já tem salvaguardas explícitas exatamente para este cenário:

```js
if (!bancoId) test.skip("Nenhum banco cadastrado no ambiente de homologação")
```

mas `compras.spec.js` não tem essa guarda.

**Correção sugerida:** `compras.spec.js` deveria criar seu próprio banco temporário no `beforeAll` (como já faz para mercado/produto) e removê-lo no `afterAll`, em vez de depender de estado deixado por outros arquivos de teste.

---

### CAUSA 5 — [PRÉ-EXISTENTE, bug de teste] Cleanup quebrado em cadastro-financeiro.spec.js — 1 teste afetado

**Teste afetado:** `cadastro-financeiro.spec.js:192` — filtro Alpine.js funciona após criar categoria.

**Sintoma:** `Error: page.evaluate: ReferenceError: page is not defined`.

**Causa raiz:** na linha 217, dentro do callback de `page.evaluate(async (...) => { ... })`, há uma chamada acidental a `page.evaluate` (o objeto Node-side `page` não existe dentro do contexto do navegador). Todas as asserções funcionais do teste (filtro, reatividade, contagem) passam — só o bloco de limpeza (exclusão da categoria de teste) quebra depois.

**Correção sugerida:** remover a linha solta `await page.evaluate` (linha 217) do bloco de cleanup.

---

### CAUSA 6 — [PRÉ-EXISTENTE, bug de teste] Seletor ambíguo em cadastro-financeiro.spec.js — 1 teste afetado

**Teste afetado:** `cadastro-financeiro.spec.js:298` — cria cartão e aparece na tabela.

**Sintoma:**

```
locator.fill: Test timeout of 30000ms exceeded.
locator resolved to 4 elements. Proceeding with the first one: input id=inputNomeBanco
element is not visible
```

**Causa raiz:** o teste usa `page.fill("input[x-model=nome]", nome)`, mas o atributo `x-model="nome"` é genérico e usado em várias abas do mesmo `cadastro/financeiro.ejs` (Bancos, Categorias, Cartões etc. — todas renderizadas no DOM simultaneamente, só ocultas por abas Bootstrap). O seletor resolve para 4 elementos; o Playwright pega o primeiro (o input oculto da aba Bancos), que nunca fica visível, estourando o timeout de 30s.

**Correção sugerida:** escopar o seletor ao formulário do cartão, por exemplo `#formCartao input[x-model=nome]`.

---

## Tabela-resumo das 15 falhas de E2E

| # | Teste | Causa | Relacionado ao pentest? |
|---|---|---|---|
| 1 | cadastro-financeiro.spec.js:192 | Causa 5 — cleanup quebrado | Não |
| 2 | cadastro-financeiro.spec.js:298 | Causa 6 — seletor ambíguo | Não |
| 3 | compras.spec.js:105 | Causa 4 — banco ausente | Não |
| 4 | compras.spec.js:143 | Causa 4 — cascata | Não |
| 5 | compras.spec.js:179 | Causa 4 — cascata | Não |
| 6-10 | contas-bancarias.spec.js (5 testes) | Causa 1 — REGRESSÃO DO FIX M4 | Sim |
| 11 | login.spec.js:82 | Causa 2 (teste desatualizado) + Causa 3 (email errado) | Parcial (M5) |
| 12-13 | login.spec.js:93, 101 | Causa 3 — email errado | Não |
| 14-15 | login.spec.js:190, 196 | Causa 3 — email errado | Não |

**Conclusão:** das 15 falhas, apenas as 5 de `contas-bancarias.spec.js` são regressão real causada pelos fixes do pentest (M4 — CSRF adicionado no backend sem atualizar o frontend correspondente). As outras 10 são bugs ou lacunas pré-existentes nos próprios arquivos de teste e2e, sem relação com as correções de segurança.

---

## UNIT — 10 falhas pré-existentes em whatsapp/client-conexao.test.js

**Sintoma**

```
TypeError: Cannot read properties of undefined (reading catch)
  at Object.iniciar (whatsapp/client.js:128:23)
  128 | _client.initialize().catch((err) => { ... })
```

**Causa raiz:** descompasso entre `whatsapp/client.js:128` (encadeia `.catch` em `initialize()`) e o mock do teste (não devolve uma Promise). Sem relação com os fixes do pentest — `client.js` só importa `whatsapp-web.js`, `qrcode`, `fs`, `path`, nada alterado nesta tarefa.

**Correção sugerida:** mock de `Client.initialize()` retornando uma Promise resolvida, ou tornar o `.catch` em `client.js` resiliente a retorno não-Promise.

---

## INTEGRAÇÃO — 149/149 passam

Nenhuma falha. Inclui os testes novos de CSRF (`csrf-financeiro.test.js`) e a renderização real das views via `safeJson` (harness de teste atualizado para prover essa local).

---

## Próximos passos sugeridos (não aplicados nesta rodada)

1. Prioridade alta: corrigir a Causa 1 (adicionar `X-CSRF-Token` nos 3 fetches de `views/financeiro/contas-bancarias.ejs`) — é a única regressão real introduzida pelos fixes de segurança.
2. Atualizar `login.spec.js` (Causas 2 e 3): trocar o e-mail e a asserção de "tentativa" pela mensagem genérica.
3. Corrigir as lacunas de fixture/seletor pré-existentes (Causas 4, 5, 6) se o usuário quiser a suíte e2e 100% verde independente do pentest.
4. Investigar/corrigir o mock de `whatsapp/client-conexao.test.js` (unit, pré-existente).
