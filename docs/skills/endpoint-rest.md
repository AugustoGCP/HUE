# Skill — Criar um endpoint REST

Quando: toda vez que uma spec (`plan.md`) incluir uma task do tipo "adicionar rota".

## Passo a passo

1. **Rota** (`routes/<modulo>.js`): define o path, método HTTP, middlewares (auth, CSRF se for mutação), e chama o controller. Zero lógica aqui além de checar que os params/query obrigatórios existem.
2. **Controller** (`controllers/<modulo>.controller.js`):
   - Extrai e normaliza input (`req.params`, `req.query`, `req.body`).
   - Chama o service correspondente.
   - Traduz o resultado/erro do service em resposta HTTP (status code certo, JSON ou render de view).
   - Nunca acessa o ORM direto.
3. **Service** (`services/<modulo>.service.js`):
   - Toda regra de negócio e toda chamada ao ORM vive aqui.
   - Lança erros de domínio (ex: `throw new Error('BANCO_NAO_ENCONTRADO')`) — o controller decide o status HTTP correspondente, o service não conhece HTTP.
4. **Teste**: unitário do service (mock do ORM) + integração do endpoint (banco de teste real) cobrindo caminho feliz e pelo menos um erro.

## Checklist antes de considerar pronto

- [ ] Rota não contém `if`/`switch` de regra de negócio.
- [ ] Mutações (`POST`/`PUT`/`PATCH`/`DELETE`) passam pelo middleware de CSRF.
- [ ] Erros de validação retornam 400 com mensagem útil; erros de "não encontrado" retornam 404; erros inesperados nunca expõem stack trace ao cliente.
- [ ] Teste de integração cobre pelo menos: caminho feliz, input inválido, recurso inexistente.

## Armadilhas comuns

- Colocar a query do ORM direto no controller "porque é rápido" — sempre volta pro service depois, só adia o trabalho.
- Esquecer CSRF em mutações feitas via `fetch` do frontend (o middleware não "adivinha" — o token precisa estar no header).
- Retornar `500` genérico para erro de validação — o cliente não consegue distinguir "bug nosso" de "você mandou algo errado".
