/**
 * Testes unitários — middleware/auth.js
 *
 * Testa sessionFingerprint e requireAuth sem Express real.
 */

const { sessionFingerprint, requireAuth } = require('../../../middleware/auth')

const VALID_IP = '127.0.0.1'
const VALID_UA = 'TestAgent/1.0'

// ─── sessionFingerprint ───────────────────────────────────────────────────────

describe('sessionFingerprint', () => {
  function req(ip, ua) {
    return { ip, headers: { 'user-agent': ua } }
  }

  test('retorna string hex de 64 caracteres (SHA-256)', () => {
    expect(sessionFingerprint(req(VALID_IP, VALID_UA))).toMatch(/^[0-9a-f]{64}$/)
  })

  test('mesmo IP e UA produzem o mesmo fingerprint (determinístico)', () => {
    const fp1 = sessionFingerprint(req('10.0.0.1', 'Chrome/100'))
    const fp2 = sessionFingerprint(req('10.0.0.1', 'Chrome/100'))
    expect(fp1).toBe(fp2)
  })

  test('IPs diferentes geram fingerprints diferentes', () => {
    const fp1 = sessionFingerprint(req('192.168.1.1', 'Chrome/100'))
    const fp2 = sessionFingerprint(req('10.0.0.1',   'Chrome/100'))
    expect(fp1).not.toBe(fp2)
  })

  test('User-Agents diferentes geram fingerprints diferentes', () => {
    const fp1 = sessionFingerprint(req('192.168.1.1', 'Chrome/100'))
    const fp2 = sessionFingerprint(req('192.168.1.1', 'Firefox/99'))
    expect(fp1).not.toBe(fp2)
  })

  test('lida com ip e user-agent undefined sem lançar exceção', () => {
    expect(() => sessionFingerprint({ ip: undefined, headers: {} })).not.toThrow()
  })
})

// ─── requireAuth ──────────────────────────────────────────────────────────────

describe('requireAuth', () => {
  // Gera um fingerprint válido para VALID_IP + VALID_UA
  const VALID_FP = sessionFingerprint({ ip: VALID_IP, headers: { 'user-agent': VALID_UA } })

  function makeValidReq(sessionOverrides = {}) {
    return {
      ip: VALID_IP,
      headers: { 'user-agent': VALID_UA },
      session: {
        usuarioId:   1,
        fingerprint: VALID_FP,
        loginAt:     Date.now(),
        destroy:     jest.fn(cb => cb && cb()),
        ...sessionOverrides
      }
    }
  }

  function makeRes() {
    return { redirect: jest.fn() }
  }

  // ── Casos de acesso liberado ──────────────────────────────────────────────

  test('chama next() para sessão completamente válida', () => {
    const next = jest.fn()
    requireAuth(makeValidReq(), makeRes(), next)
    expect(next).toHaveBeenCalledTimes(1)
  })

  test('sessão criada há 7h59 ainda é válida', () => {
    const next = jest.fn()
    const req  = makeValidReq({ loginAt: Date.now() - (7 * 3600000 + 59 * 60000) })
    requireAuth(req, makeRes(), next)
    expect(next).toHaveBeenCalledTimes(1)
  })

  // ── Sem sessão / sem usuário ──────────────────────────────────────────────

  test('redireciona para /login quando req.session é null', () => {
    const res  = makeRes()
    const next = jest.fn()
    requireAuth({ ip: VALID_IP, headers: { 'user-agent': VALID_UA }, session: null }, res, next)
    expect(res.redirect).toHaveBeenCalledWith('/login')
    expect(next).not.toHaveBeenCalled()
  })

  test('redireciona para /login quando usuarioId é undefined', () => {
    const res  = makeRes()
    const next = jest.fn()
    requireAuth(makeValidReq({ usuarioId: undefined }), res, next)
    expect(res.redirect).toHaveBeenCalledWith('/login')
    expect(next).not.toHaveBeenCalled()
  })

  // ── Fingerprint inválido (session hijacking) ──────────────────────────────

  test('destrói sessão e redireciona quando fingerprint não bate', () => {
    const res = makeRes()
    const next = jest.fn()
    const req  = makeValidReq({ fingerprint: 'fingerprint_falso_de_outro_dispositivo' })
    requireAuth(req, res, next)
    expect(req.session.destroy).toHaveBeenCalled()
    expect(res.redirect).toHaveBeenCalledWith('/login')
    expect(next).not.toHaveBeenCalled()
  })

  test('destrói sessão quando IP da requisição mudou', () => {
    const res = makeRes()
    const next = jest.fn()
    const req  = makeValidReq({ fingerprint: VALID_FP })
    req.ip = '10.99.99.99' // IP diferente do armazenado no fingerprint
    requireAuth(req, res, next)
    expect(req.session.destroy).toHaveBeenCalled()
    expect(res.redirect).toHaveBeenCalledWith('/login')
    expect(next).not.toHaveBeenCalled()
  })

  // ── Timeout absoluto ──────────────────────────────────────────────────────

  test('destrói sessão quando timeout absoluto de 8h expirou', () => {
    const res = makeRes()
    const next = jest.fn()
    const req  = makeValidReq({ loginAt: Date.now() - (9 * 3600000) }) // 9h atrás
    requireAuth(req, res, next)
    expect(req.session.destroy).toHaveBeenCalled()
    expect(res.redirect).toHaveBeenCalledWith('/login')
    expect(next).not.toHaveBeenCalled()
  })

  test('destrói sessão quando loginAt está ausente', () => {
    const res = makeRes()
    const next = jest.fn()
    const req  = makeValidReq({ loginAt: undefined })
    requireAuth(req, res, next)
    expect(req.session.destroy).toHaveBeenCalled()
    expect(next).not.toHaveBeenCalled()
  })

  test('sessão expirada a exatos 8h+1ms é rejeitada', () => {
    const res = makeRes()
    const next = jest.fn()
    const req  = makeValidReq({ loginAt: Date.now() - (8 * 3600000 + 1) })
    requireAuth(req, res, next)
    expect(req.session.destroy).toHaveBeenCalled()
    expect(next).not.toHaveBeenCalled()
  })
})
