const { validateToken }      = require('../lib/csrf')
const { ValidationError }    = require('../lib/errors')
const { sessionFingerprint, requestDiagnostics } = require('../middleware/auth')
const AuthService            = require('../services/auth.service')

function loginPage(req, res) {
  if (req.session.usuarioId) return res.redirect('/dashboard')
  res.render('auth/login', { title: 'Login', erro: null })
}

async function login(req, res) {
  if (!validateToken(req)) {
    return res.status(403).render('auth/login', {
      title: 'Login',
      erro:  'Requisição inválida. Recarregue a página e tente novamente.'
    })
  }

  const { email, senha } = req.body

  try {
    const usuario = await AuthService.autenticar(email, senha)

    req.session.regenerate(err => {
      if (err) return res.render('auth/login', { title: 'Login', erro: 'Erro interno. Tente novamente.' })

      req.session.usuarioId   = usuario.id
      req.session.usuarioNome = usuario.nome
      req.session.fingerprint = sessionFingerprint(req)
      req.session.loginAt     = Date.now()

      console.log('[auth] login bem-sucedido', { sessionId: req.sessionID, usuarioId: usuario.id, diagnostico: requestDiagnostics(req) })

      req.session.save(err2 => {
        if (err2) return res.render('auth/login', { title: 'Login', erro: 'Erro interno. Tente novamente.' })
        res.redirect('/dashboard')
      })
    })
  } catch (e) {
    if (e instanceof ValidationError) {
      return res.render('auth/login', { title: 'Login', erro: e.message })
    }
    console.error(e)
    res.render('auth/login', { title: 'Login', erro: 'Erro interno. Tente novamente.' })
  }
}

function logout(req, res) {
  req.session.destroy(() => {
    res.clearCookie('hue.sid')
    res.redirect('/login')
  })
}

module.exports = { loginPage, login, logout }
