# Plan — Fingerprint de sessão robusto atrás de proxy

| # | Task | Requisitos | Status | Critério de pronto |
|---|------|-----------|--------|---------------------|
| 1 | Adicionar `clientIp(req)` em `middleware/auth.js`; usar em `sessionFingerprint` e em `requestDiagnostics` (campo `ip`) no lugar de `req.ip` direto; exportar `clientIp` junto dos demais | REQ-1, REQ-2, REQ-3, REQ-4 | Concluída | Testes unitários cobrindo os 4 requisitos passam (72/72 em tests/unit/auth + tests/unit/middleware); unit 665/675 (10 falhas pré-existentes não relacionadas), integração 149/149, e2e 103/114 (11 falhas idênticas à baseline anterior, zero regressão nova) |

Escopo pequeno o suficiente para uma única task atômica (bug fix — ver FAQ em `docs/CLAUDE.md`).
