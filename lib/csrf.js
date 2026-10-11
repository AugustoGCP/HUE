// Proteção CSRF via HMAC-SHA256 com secret por sessão.
// Token válido por ~30 minutos (minuto atual + 29 anteriores).
// Não requer dependências externas.

const crypto = require('crypto')

function ensureSecret(req) {
  if (!req.session.csrfSecret) {
    req.session.csrfSecret = crypto.randomBytes(32).toString('hex')
  }
  return req.session.csrfSecret
}

function generateToken(req) {
  const secret = ensureSecret(req)
  const minute = Math.floor(Date.now() / 60000)
  return crypto.createHmac('sha256', secret).update(String(minute)).digest('hex')
}

function validateToken(req) {
  const secret = req.session && req.session.csrfSecret
  if (!secret) return false

  const raw = (req.body && req.body._csrf) || req.headers['x-csrf-token']
  if (!raw || raw.length !== 64) return false

  const tokenBuf = Buffer.from(raw, 'hex')
  if (tokenBuf.length !== 32) return false

  const minute = Math.floor(Date.now() / 60000)
  const window = Array.from({ length: 30 }, (_, i) => minute - i)
  for (const t of window) {
    const expected    = crypto.createHmac('sha256', secret).update(String(t)).digest('hex')
    const expectedBuf = Buffer.from(expected, 'hex')
    if (crypto.timingSafeEqual(tokenBuf, expectedBuf)) return true
  }
  return false
}

// Middleware: rejeita mutations sem token válido.
function csrfMiddleware(req, res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next()
  if (validateToken(req)) return next()

  const wantsJson = (req.headers.accept || '').includes('application/json') ||
                    req.headers['content-type'] === 'application/json' ||
                    req.xhr
  if (wantsJson) return res.status(403).json({ erro: 'Token CSRF inválido.' })
  res.status(403).send('Requisição inválida. Recarregue a página.')
}

module.exports = { generateToken, validateToken, csrfMiddleware }
