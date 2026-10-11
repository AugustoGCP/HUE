const crypto = require('crypto')

const ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000 // 8 horas desde o login

// SHA-256 do IP + User-Agent — vincula a sessão ao contexto do browser.
function sessionFingerprint(req) {
  return crypto.createHash('sha256')
    .update((req.ip || '') + '|' + (req.headers['user-agent'] || ''))
    .digest('hex')
}

function requireAuth(req, res, next) {
  if (!req.session || !req.session.usuarioId) {
    return res.redirect('/login')
  }

  // Rejeita sessão se o IP ou User-Agent mudou (cookie roubado / session hijacking)
  if (req.session.fingerprint !== sessionFingerprint(req)) {
    req.session.destroy(() => res.redirect('/login'))
    return
  }

  // Timeout absoluto: expira 8h após o login independente de atividade
  if (!req.session.loginAt || Date.now() > req.session.loginAt + ABSOLUTE_TIMEOUT_MS) {
    req.session.destroy(() => res.redirect('/login'))
    return
  }

  next()
}

module.exports = { requireAuth, sessionFingerprint }
