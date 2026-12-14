# Skill — Tratamento de erros

Quando: toda vez que um service pode falhar de forma previsível (não encontrado, conflito, validação) ou imprevisível (erro de infra).

## Princípio

O service lança erros de **domínio** (o que aconteceu, em termos do negócio). O controller traduz erro de domínio em resposta HTTP. A view/frontend traduz resposta HTTP em feedback ao usuário (toast). Nenhuma camada pula a camada seguinte.

## Padrão

```js
// service
async function darBaixa(id, bancoId) {
  const conta = await prisma.contaFixa.findUnique({ where: { id } });
  if (!conta) throw new DomainError('CONTA_NAO_ENCONTRADA', 404);
  if (conta.status === 'PAGO') throw new DomainError('CONTA_JA_PAGA', 409);
  // ...
}

// controller
try {
  const resultado = await service.darBaixa(id, bancoId);
  res.json(resultado);
} catch (err) {
  if (err instanceof DomainError) return res.status(err.status).json({ erro: err.message });
  console.error(err); // erro inesperado -- logar, nunca expor detalhe interno ao cliente
  res.status(500).json({ erro: 'Erro interno' });
}
```

Adapte `DomainError` ao padrão que o projeto já usa — o ponto não é a classe específica, é a separação de responsabilidade.

## Checklist antes de considerar pronto

- [ ] Toda falha previsível (não encontrado, conflito, validação) tem um tipo de erro de domínio próprio, não um `throw new Error('string solta')` genérico.
- [ ] Controller nunca deixa um erro inesperado estourar sem log — stack trace vai pro log do servidor, nunca pro cliente.
- [ ] Mensagem de erro para o usuário é acionável ("banco não encontrado") e não técnica ("Cannot read property 'id' of undefined").
- [ ] Erro de infra (banco fora, timeout) retorna 500 genérico — não detalha qual query falhou.

## Armadilhas comuns

- Usar o mesmo tipo de erro para "não encontrado" e "erro de validação" — o controller não consegue decidir entre 404 e 400 sem inspecionar a mensagem como string.
- Deixar o `catch` silenciar o erro sem logar — vira um bug invisível que só aparece quando o usuário reclama.
