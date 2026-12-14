# Requirements — Fingerprint de sessão robusto atrás de proxy

**Status:** Aprovado
**Feature:** `fingerprint-sessao-atras-de-proxy`
**Autor da spec:** Claude — aprovado pelo usuário na conversa que originou esta spec

## Contexto

Em produção (Render, atrás de Cloudflare + balanceador interno do Render), usuários eram
deslogados em segundos. Logs de diagnóstico (ver `docs/lessons/2026-12-14-sessao-expira-em-segundos-sem-log-diagnostico.md`)
confirmaram a causa: `sessionFingerprint` usa `req.ip`, resolvido pelo Express via `trust proxy: 1`
a partir de `X-Forwarded-For`. A cadeia real tem 3 hops — `[IP real do cliente, edge do
Cloudflare, balanceador interno do Render]` — e `req.ip` acaba resolvendo para o balanceador
interno, que **muda a cada requisição**, enquanto o IP real do cliente (sempre a primeira posição
da cadeia) permanece estável. Isso faz o fingerprint nunca bater na segunda requisição.

## Requisitos (formato EARS)

**REQ-1 (Ubíquo)**
O SISTEMA DEVE derivar o IP usado no fingerprint de sessão a partir do **primeiro** endereço da
lista em `X-Forwarded-For`, quando esse header estiver presente e não-vazio.

**REQ-2 (Comportamento indesejado — SE/ENTÃO)**
SE o header `X-Forwarded-For` não estiver presente (ex.: conexão direta em desenvolvimento local,
sem proxy), ENTÃO O SISTEMA DEVE usar `req.ip` como IP do fingerprint — comportamento idêntico ao
atual nesse caso, sem mudança para quem roda localmente.

**REQ-3 (Comportamento indesejado — SE/ENTÃO)**
SE o header `X-Forwarded-For` existir mas vier vazio, só com espaços, ou com o primeiro segmento
vazio (ex.: `",1.2.3.4"`), ENTÃO O SISTEMA DEVE cair no mesmo comportamento do REQ-2 (usar
`req.ip`), nunca lançar exceção nem produzir um IP vazio/inválido no fingerprint.

**REQ-4 (Ubíquo)**
O SISTEMA DEVE usar a mesma função de resolução de IP tanto em `sessionFingerprint` quanto em
`requestDiagnostics` (os logs de diagnóstico já existentes), para que os logs de produção sempre
mostrem exatamente o IP que o fingerprint de fato usou — nunca dois valores divergentes para o
mesmo request.

## Fora de escopo

- Mudar o algoritmo de hash do fingerprint (continua SHA-256 de IP + User-Agent).
- Mudar o valor de `trust proxy` em `app.js`.
- Mudar qualquer outro comportamento de `requireAuth` (timeout absoluto, destroy, redirects).
- Mudar o formato/shape dos logs de diagnóstico já existentes — só a fonte do campo `ip` muda.

## Status

- [x] Rascunho
- [x] Em revisão
- [x] Aprovado ← estado atual
