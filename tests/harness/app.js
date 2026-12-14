/**
 * Harness — App Express para testes de integração
 *
 * createTestApp(routes) cria uma instância Express mínima com:
 *   - Sessão fake autenticada (usuarioId: 1)
 *   - CSRF secret fixo + auto-injeção de token válido em cada request
 *   - View engine EJS configurado
 *
 * Parâmetro routes: array de pares [mountPath, router]
 *
 *   Exemplos:
 *     createTestApp([['/cadastro',   require('../../../routes/cadastro')]])
 *     createTestApp([['/financeiro', require('../../../routes/financeiro')]])
 *     createTestApp([['/financeiro', require('../../../routes/financeiro')],
 *                    ['/cadastro',   require('../../../routes/cadastro')]])
 *
 * TEST_CSRF_SECRET é exportado para testes que precisam gerar tokens fora
 * do contexto de um request (ex: headers de supertest manuais).
 */

const express           = require('express')
const path              = require('path')
const { generateToken } = require('../../lib/csrf')

const TEST_CSRF_SECRET = 'hue-test-csrf-secret-fixo-para-isolamento-de-testes-12345678901234'

function createTestApp(routes = []) {
  const app = express()

  app.use(express.json())
  app.use(express.urlencoded({ extended: false }))

  // Injeta sessão autenticada e CSRF automático em todos os requests.
  // O token só é injetado se o teste não enviou um próprio — permite testar
  // ausência de token explicitamente passando header/body vazio.
  app.use((req, res, next) => {
    req.session = { usuarioId: 1, usuarioNome: 'Teste', csrfSecret: TEST_CSRF_SECRET }
    if (!req.headers['x-csrf-token'] && !req.body?._csrf) {
      req.headers['x-csrf-token'] = generateToken(req)
    }
    res.locals.csrfToken   = generateToken(req)
    res.locals.usuarioNome = 'Teste'
    res.locals.safeJson    = require('../../lib/safe-json').safeJsonForScript
    next()
  })

  app.set('view engine', 'ejs')
  app.set('views', path.join(__dirname, '../../views'))
  app.locals.usuarioNome = 'Teste'

  for (const [mountPath, router] of routes) {
    app.use(mountPath, router)
  }

  return app
}

module.exports = { createTestApp, TEST_CSRF_SECRET }
