# Design — Fingerprint de sessão robusto atrás de proxy

## Decisão de arquitetura

Nova função pura `clientIp(req)` em `middleware/auth.js`, usada nos dois lugares que hoje leem
`req.ip` diretamente: `sessionFingerprint` e `requestDiagnostics`.

```
middleware/auth.js
  clientIp(req)            -- NOVA: resolve o IP "real" a partir de X-Forwarded-For[0]
        |
        +--> sessionFingerprint(req)   -- passa a chamar clientIp(req) em vez de req.ip
        |
        +--> requestDiagnostics(req)   -- campo `ip` passa a vir de clientIp(req) em vez de req.ip
```

## Fluxo (REQ-1, REQ-2, REQ-3)

```js
function clientIp(req) {
  const xff = req.headers['x-forwarded-for']
  if (xff) {
    const first = xff.split(',')[0].trim()
    if (first) return first
  }
  return req.ip
}
```

1. Se `X-Forwarded-For` existe e, depois de pegar o primeiro segmento (antes da primeira vírgula)
   e aparar espaços, sobra uma string não-vazia → usa esse valor (REQ-1).
2. Qualquer outro caso (header ausente, vazio, ou primeiro segmento vazio) → cai em `req.ip`
   (REQ-2, REQ-3).

Por que o **primeiro** segmento e não contar hops: cada proxy só **adiciona** ao final da cadeia
`X-Forwarded-For`, nunca reordena os anteriores — então a posição 0 é estável mesmo que o número
de hops internos do Render mude no futuro. Isso é mais robusto que ajustar `trust proxy` para um
número fixo de hops (rejeitado — ver "Alternativas consideradas").

## Dados

Nenhuma mudança de schema/persistência. `req.session.fingerprint` continua sendo um hash SHA-256;
só a entrada (`ip`) passa a vir de `clientIp(req)`.

## Tratamento de erro

Função pura, sem I/O, não lança exceção — pior caso (header malformado) sempre cai no fallback
`req.ip`, que é o comportamento de hoje.

## Alternativas consideradas

- **Ajustar `trust proxy` para `2` (contando os hops observados nos logs):** rejeitado — frágil a
  mudanças futuras na topologia interna do Render (se eles adicionarem/removerem um hop, quebra de
  novo com o mesmo sintoma). Ver `docs/lessons/2026-12-14-sessao-expira-em-segundos-sem-log-diagnostico.md`.
- **Remover o IP do fingerprint, manter só User-Agent:** rejeitado — enfraquece a proteção contra
  sequestro de sessão sem necessidade, já que o IP real está disponível e é estável via
  `X-Forwarded-For[0]`.
