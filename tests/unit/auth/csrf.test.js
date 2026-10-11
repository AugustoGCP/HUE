/**
 * Testes unitários — lib/csrf.js
 *
 * Testa as funções puras: generateToken, validateToken, csrfMiddleware.
 * Nenhuma conexão com banco ou Express real.
 */

const crypto = require('crypto')
const { generateToken, validateToken, csrfMiddleware } = require('../../../lib/csrf')

// ─── generateToken ────────────────────────────────────────────────────────────

describe('generateToken', () => {
  test('retorna string hex de 64 caracteres', () => {
    const req = { session: {} }
    expect(generateToken(req)).toMatch(/^[0-9a-f]{64}$/)
  })

  test('cria csrfSecret na sessão quando não existe', () => {
    const req = { session: {} }
    generateToken(req)
    expect(req.session.csrfSecret).toBeDefined()
    expect(req.session.csrfSecret).toHaveLength(64) // 32 bytes hex
  })

  test('reutiliza csrfSecret existente sem sobrescrever', () => {
    const secret = crypto.randomBytes(32).toString('hex')
    const req    = { session: { csrfSecret: secret } }
    generateToken(req)
    expect(req.session.csrfSecret).toBe(secret)
  })

  test('é determinístico para o mesmo secret no mesmo minuto', () => {
    const req = { session: {} }
    const t1  = generateToken(req)
    const t2  = generateToken(req)
    expect(t1).toBe(t2)
  })

  test('tokens de secrets diferentes são diferentes', () => {
    const req1 = { session: { csrfSecret: crypto.randomBytes(32).toString('hex') } }
    const req2 = { session: { csrfSecret: crypto.randomBytes(32).toString('hex') } }
    expect(generateToken(req1)).not.toBe(generateToken(req2))
  })
})

// ─── validateToken ────────────────────────────────────────────────────────────

describe('validateToken', () => {
  function makeReq() {
    return { session: {}, body: {}, headers: {} }
  }

  test('retorna true para token válido no body (_csrf)', () => {
    const req   = makeReq()
    const token = generateToken(req)
    req.body._csrf = token
    expect(validateToken(req)).toBe(true)
  })

  test('retorna true para token válido no header x-csrf-token', () => {
    const req   = makeReq()
    const token = generateToken(req)
    req.headers['x-csrf-token'] = token
    expect(validateToken(req)).toBe(true)
  })

  test('body tem precedência sobre header quando ambos presentes', () => {
    const req   = makeReq()
    const token = generateToken(req)
    req.body._csrf              = token
    req.headers['x-csrf-token'] = 'invalido' + '0'.repeat(60)
    // body tem token válido → true
    expect(validateToken(req)).toBe(true)
  })

  test('retorna false quando não há token nem no body nem no header', () => {
    const req = makeReq()
    generateToken(req) // cria o secret
    expect(validateToken(req)).toBe(false)
  })

  test('retorna false quando csrfSecret não existe na sessão', () => {
    const req = makeReq()
    req.body._csrf = 'a'.repeat(64)
    expect(validateToken(req)).toBe(false)
  })

  test('retorna false para token com comprimento diferente de 64', () => {
    const req = makeReq()
    generateToken(req)
    req.body._csrf = 'abc123' // muito curto
    expect(validateToken(req)).toBe(false)
  })

  test('retorna false para token correto comprimento mas valor errado', () => {
    const req = makeReq()
    generateToken(req)
    req.body._csrf = 'a'.repeat(64) // hex inválido (não corresponde ao HMAC)
    expect(validateToken(req)).toBe(false)
  })

  test('token do minuto anterior ainda é aceito (grace period de 1 minuto)', () => {
    const secret       = crypto.randomBytes(32).toString('hex')
    const req          = { session: { csrfSecret: secret }, body: {}, headers: {} }
    const minuteAntes  = Math.floor(Date.now() / 60000) - 1
    const tokenAntigo  = crypto.createHmac('sha256', secret)
      .update(String(minuteAntes)).digest('hex')

    req.body._csrf = tokenAntigo
    expect(validateToken(req)).toBe(true)
  })

  test('token de 31 minutos atrás é rejeitado (fora da janela de 30 min)', () => {
    const secret      = crypto.randomBytes(32).toString('hex')
    const req         = { session: { csrfSecret: secret }, body: {}, headers: {} }
    const minuteVelho = Math.floor(Date.now() / 60000) - 31
    const tokenVelho  = crypto.createHmac('sha256', secret)
      .update(String(minuteVelho)).digest('hex')

    req.body._csrf = tokenVelho
    expect(validateToken(req)).toBe(false)
  })

  test('sessão null retorna false sem lançar exceção', () => {
    const req = { session: null, body: { _csrf: 'a'.repeat(64) }, headers: {} }
    expect(() => validateToken(req)).not.toThrow()
    expect(validateToken(req)).toBe(false)
  })
})

// ─── csrfMiddleware ───────────────────────────────────────────────────────────

describe('csrfMiddleware', () => {
  function makeRes() {
    const res = {
      status: jest.fn().mockReturnThis(),
      json:   jest.fn().mockReturnThis(),
      send:   jest.fn().mockReturnThis(),
    }
    return res
  }

  function makeReq(method, { token = null, isJson = true } = {}) {
    const req = {
      method,
      session: {},
      body:    {},
      headers: {
        accept:         isJson ? 'application/json' : 'text/html',
        'content-type': isJson ? 'application/json' : 'application/x-www-form-urlencoded',
      },
    }
    if (token) req.body._csrf = token
    return req
  }

  test.each(['GET', 'HEAD', 'OPTIONS'])('%s passa sem validação', (method) => {
    const req  = makeReq(method)
    const res  = makeRes()
    const next = jest.fn()
    csrfMiddleware(req, res, next)
    expect(next).toHaveBeenCalledTimes(1)
    expect(res.status).not.toHaveBeenCalled()
  })

  test('POST com token válido chama next()', () => {
    const req   = makeReq('POST')
    const token = generateToken(req) // gera e seta o secret
    req.body._csrf = token
    const res  = makeRes()
    const next = jest.fn()
    csrfMiddleware(req, res, next)
    expect(next).toHaveBeenCalledTimes(1)
    expect(res.status).not.toHaveBeenCalled()
  })

  test.each(['POST', 'PUT', 'DELETE'])('%s sem token retorna 403', (method) => {
    const req  = makeReq(method)
    generateToken(req) // cria o secret mas não injeta token na req
    const res  = makeRes()
    const next = jest.fn()
    csrfMiddleware(req, res, next)
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(403)
  })

  test('rejeição retorna JSON para requisição com Content-Type application/json', () => {
    const req  = makeReq('POST', { isJson: true })
    const res  = makeRes()
    const next = jest.fn()
    csrfMiddleware(req, res, next)
    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ erro: expect.any(String) }))
    expect(res.send).not.toHaveBeenCalled()
  })

  test('rejeição retorna texto para requisição de formulário HTML', () => {
    const req  = makeReq('POST', { isJson: false })
    const res  = makeRes()
    const next = jest.fn()
    csrfMiddleware(req, res, next)
    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.send).toHaveBeenCalled()
    expect(res.json).not.toHaveBeenCalled()
  })

  test('token inválido (hex errado) retorna 403', () => {
    const req  = makeReq('POST', { token: 'f'.repeat(64) })
    generateToken(req) // cria secret mas o token acima não corresponde
    const res  = makeRes()
    const next = jest.fn()
    csrfMiddleware(req, res, next)
    expect(next).not.toHaveBeenCalled()
    expect(res.status).toHaveBeenCalledWith(403)
  })
})
