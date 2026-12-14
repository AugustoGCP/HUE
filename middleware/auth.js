const crypto = require('crypto')

const ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000 // 8 horas desde o login

// Resolve o IP real do cliente a partir do primeiro endereço em X-Forwarded-For
// (atrás de Cloudflare + balanceador interno do Render, req.ip aponta pro balanceador,
// que muda a cada requisição — o primeiro IP da cadeia é o do cliente e é estável).
function clientIp(req) {
  const xff = req.headers['x-forwarded-for']
  if (xff) {
    const first = xff.split(',')[0].trim()
    if (first) return first
  }
  return req.ip
}

// SHA-256 do IP + User-Agent — vincula a sessão ao contexto do browser.
function sessionFingerprint(req) {
  return crypto.createHash('sha256')
    .update((clientIp(req) || '') + '|' + (req.headers['user-agent'] || ''))
    .digest('hex')
}

// Monta dados de diagnóstico da requisição (IP, X-Forwarded-For, User-Agent) — não loga nada.
function requestDiagnostics(req) {
  return {
    ip: clientIp(req),
    xForwardedFor: req.headers['x-forwarded-for'] || null,
    userAgent: req.headers['user-agent'] || ''
  }
}

function requireAuth(req, res, next) {
  if (!req.session || !req.session.usuarioId) {
    return res.redirect('/login')
  }

  // Rejeita sessão se o IP ou User-Agent mudou (cookie roubado / session hijacking)
  if (req.session.fingerprint !== sessionFingerprint(req)) {
    console.warn('[auth] sessão destruída — fingerprint mismatch', { sessionId: req.sessionID, usuarioId: req.session.usuarioId, atual: requestDiagnostics(req), fingerprintSalvo: req.session.fingerprint, fingerprintAtual: sessionFingerprint(req) })
    req.session.destroy(() => res.redirect('/login'))
    return
  }

  // Timeout absoluto: expira 8h após o login independente de atividade
  if (!req.session.loginAt || Date.now() > req.session.loginAt + ABSOLUTE_TIMEOUT_MS) {
    console.warn('[auth] sessão destruída — timeout absoluto', { sessionId: req.sessionID, usuarioId: req.session.usuarioId, loginAt: req.session.loginAt, agora: Date.now(), decorridoMs: Date.now() - req.session.loginAt })
    req.session.destroy(() => res.redirect('/login'))
    return
  }

  next()
}

module.exports = { requireAuth, sessionFingerprint, requestDiagnostics, clientIp }
