/**
 * Harness — Helpers de CSRF para testes de integração
 *
 * csrfToken()  → string com token válido para o secret de teste
 * csrfHeader() → objeto { 'X-CSRF-Token': token } pronto para supertest/.set()
 *
 * Usa o mesmo TEST_CSRF_SECRET do harness/app.js — tokens gerados aqui são
 * aceitos pelo csrfMiddleware dentro de qualquer app criado com createTestApp().
 */

const { generateToken }    = require('../../lib/csrf')
const { TEST_CSRF_SECRET } = require('./app')

const _fakeReq = { session: { csrfSecret: TEST_CSRF_SECRET } }

function csrfToken()  { return generateToken(_fakeReq) }
function csrfHeader() { return { 'X-CSRF-Token': csrfToken() } }

module.exports = { csrfToken, csrfHeader }
