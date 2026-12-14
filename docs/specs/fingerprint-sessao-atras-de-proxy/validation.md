# Validation — Fingerprint de sessão robusto atrás de proxy

| Requisito | Critério de aceite | Como verificar | Status |
|---|---|---|---|
| REQ-1 | Com `X-Forwarded-For` presente, `clientIp`/`sessionFingerprint`/`requestDiagnostics` usam o primeiro IP da lista | `tests/unit/auth/auth-middleware.test.js` — XFF com múltiplos hops, confere que o primeiro é usado | Verificado |
| REQ-2 | Sem `X-Forwarded-For`, usa `req.ip` (comportamento atual) | Mesmo arquivo — request sem o header | Verificado |
| REQ-3 | `X-Forwarded-For` vazio/malformado não lança exceção e cai em `req.ip` | Mesmo arquivo — header `''`, `'   '`, `',1.2.3.4'` | Verificado |
| REQ-4 | `sessionFingerprint` e `requestDiagnostics` usam exatamente o mesmo IP para o mesmo request | Mesmo arquivo — compara os dois resultados para o mesmo `req` mockado | Verificado |

## Checklist manual (quando aplicável)

- [ ] Depois do deploy no Render, confirmar nos logs (`[auth] login bem-sucedido` /
      `[auth] sessão destruída`) que o campo `ip` passa a ficar estável entre requisições da
      mesma sessão, batendo com a primeira posição de `xForwardedFor`. **Pendente de confirmação
      do usuário após o deploy desta versão.**
- [ ] Confirmar que a sessão não cai mais sozinha em produção. **Pendente de confirmação do
      usuário após o deploy desta versão.**

## Critério de fechamento da feature

REQ-1 a REQ-4 verificados por teste automatizado + checklist manual concluído após deploy = task
do `plan.md` pode ser marcada Concluída.
