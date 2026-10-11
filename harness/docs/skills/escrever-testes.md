# Skill — Escrever testes para uma feature nova

Quando: ao fechar qualquer task de `plan.md` que produz código executável.

## Qual tipo de teste para qual coisa

| Tipo | Quando usar | Onde |
|---|---|---|
| Unitário | Lógica pura de um service/função (cálculo, validação, transformação) — mocka o ORM/IO | `tests/unit/` |
| Integração | Fluxo que toca o banco de teste real (criar → ler → soft delete → reverter efeito colateral) | `tests/integration/` |
| E2E | Fluxo completo pela UI (clique, formulário, modal) — só quando a lógica não é testável de forma mais barata em unit/integration | `tests/e2e/` |
| DOM | Lógica client-side extraída para `public/js/*.js` | `tests/dom/` |

Regra geral: prefira o teste mais barato que ainda prova o comportamento. Não escreva E2E para algo que um teste unitário do service já cobre.

## Passo a passo

1. Olhe `validation.md` da spec — cada linha da tabela é (no mínimo) um teste.
2. Escreva o teste **antes ou junto** da implementação, nunca só depois "se der tempo".
3. Cubra: caminho feliz, pelo menos um caminho de erro, e qualquer edge case que o `requirements.md` tenha citado explicitamente (ex: "SE X ENTÃO...").
4. Rode a suíte completa, não só o arquivo novo — garanta que nada regrediu.
5. Nunca aponte testes para o banco de produção — sempre o banco de homologação/teste dedicado.

## Armadilhas comuns

- Mockar o banco em teste de integração — isso devolve o teste pro nível "unitário" sem avisar ninguém; se o objetivo era testar a integração real, o mock esconde exatamente o que se queria pegar.
- Testar só o caminho feliz e deixar o `SE/ENTÃO` do `requirements.md` sem cobertura.
- Depender de ordem de execução entre testes (um teste cria dado que o próximo espera encontrar) — cada teste deve poder rodar isolado.
