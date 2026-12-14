# Sessão expirando em segundos em produção, sem log pra diagnosticar

- **Data:** 2026-12-14
- **Onde:** `middleware/auth.js` (requireAuth, fingerprint de sessão), produção no Render

## O que aconteceu

Em produção (Render, atrás de proxy reverso), o usuário relatou que a sessão expira em poucos segundos — acessa o dashboard e é jogado de volta pro `/login` quase imediatamente. A tabela `sessions` do `connect-pg-simple` mostrava `expire` saudável (~8h no futuro, batendo com o `maxAge` do cookie), descartando problema de relógio/timezone no banco de sessão. Isso deixou como suspeito principal o `requireAuth`, que destrói a sessão quando o fingerprint (hash de IP + User-Agent) não bate com o salvo no login — e, atrás do proxy do Render, o `req.ip` resolvido pode variar entre requisições dependendo de quantos hops de proxy existem de fato vs. o que `trust proxy` assume.

**O problema real, porém, foi perceber que não havia NENHUM log que mostrasse os valores reais** (IP/UA no login vs. IP/UA na requisição que falhou) — a investigação parou ali até se adicionar instrumentação.

## Causa raiz

Código de segurança que destrói sessão/nega acesso foi escrito sem nenhum log explicando POR QUE — tanto o branch de fingerprint mismatch quanto o de timeout absoluto simplesmente destruíam a sessão e redirecionavam, silenciosamente. Em produção, sem acesso a um debugger, isso torna qualquer investigação de comportamento de segurança quase impossível sem antes fazer um deploy só pra adicionar logs.

## Regra para não repetir

**Todo fluxo que nega acesso, invalida sessão, ou rejeita uma requisição por um motivo de segurança/validação não-óbvio deve logar o motivo e o contexto relevante no momento em que a decisão é tomada** — não adicionar isso só reativamente depois que já virou um incidente em produção. Isso vale especialmente para: checagens de fingerprint/sessão, rate limiting, CSRF, timeouts. O log deve conter informação suficiente pra reconstruir o "porquê" sem precisar reproduzir o bug (ex.: aqui, `sessionId`, `usuarioId`, IP/UA atuais e os valores salvos para comparação).

Essa regra também foi promovida a princípio geral do processo — ver `docs/AGENTS.md` §7 (elaborar logs de diagnóstico faz parte da entrega, não é extra opcional).

## Referências

`middleware/auth.js` (`requestDiagnostics`, logs em `requireAuth`), `controllers/auth.controller.js` (log no login bem-sucedido), `tests/unit/auth/auth-middleware.test.js`.
