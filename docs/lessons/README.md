# Lessons — erros documentados

Toda vez que um erro for encontrado durante o desenvolvimento (bug introduzido, regressão, suposição errada, falha de teste cuja causa raiz não era óbvia), ele deve virar um arquivo aqui **antes de ser esquecido**. O objetivo é que o mesmo erro nunca precise ser redescoberto do zero por outra sessão ou outra pessoa.

Ver a regra completa em `docs/AGENTS.md` §5 — isso é obrigatório, não opcional.

## Quando criar uma lição

- Um fix aplicado corrigiu algo que havia sido quebrado sem perceber (regressão).
- Uma suposição que parecia óbvia se revelou errada na prática.
- Um teste falhou por uma causa que não é trivial de adivinhar.
- Uma vulnerabilidade/erro pré-existente foi descoberta (ex.: por um pentest ou code review).

Não é necessário para erros de digitação óbvios corrigidos na hora.

## Quando NÃO é uma lição

- Preferência de organização/nomenclatura sem erro real envolvido (isso é decisão de arquitetura — ver `docs/architecture.md`).
- Algo que já está documentado aqui — nesse caso, apenas referencie o arquivo existente.

## Antes de investigar um erro do zero

Procure aqui primeiro — ele pode já estar documentado, com causa raiz e regra prontas.

## Convenção de nome de arquivo

`AAAA-MM-DD-slug-curto-em-kebab-case.md`

## Template de cada lição

```markdown
# <Título curto do erro>

- **Data:** AAAA-MM-DD
- **Onde:** arquivo(s)/módulo(s) afetado(s)

## O que aconteceu

(sintoma observado — o que quebrou, como foi percebido)

## Causa raiz

(por que aconteceu — não apenas o que, mas o porquê estrutural)

## Regra para não repetir

(ação concreta e verificável — não "ter mais cuidado")

## Referências

(relatório, PR, arquivo de teste, commit, etc.)
```
