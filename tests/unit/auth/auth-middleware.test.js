/**
 * Testes unitários — middleware/auth.js
 *
 * Testa sessionFingerprint e requireAuth sem Express real.
 */

const { sessionFingerprint, requireAuth, requestDiagnostics, clientIp } = require('../../../middleware/auth')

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

// ─── requestDiagnostics ────────────────────────────────────────────────────
// Instrumentação de diagnóstico (ver docs/lessons/) para investigar sessão
// expirando em produção atrás do proxy do Render.

describe('requestDiagnostics', () => {
  test('monta objeto com ip, xForwardedFor e userAgent a partir do req', () => {
    const req = {
      ip: '1.2.3.4',
      headers: {
        'x-forwarded-for': '5.6.7.8',
        'user-agent': 'UA-X',
      },
    }

    // `ip` reflete clientIp(req) — com X-Forwarded-For presente, é o primeiro IP da cadeia
    // (5.6.7.8), não o req.ip bruto do Express (ver docs/specs/fingerprint-sessao-atras-de-proxy/).
    expect(requestDiagnostics(req)).toEqual({
      ip: '5.6.7.8',
      xForwardedFor: '5.6.7.8',
      userAgent: 'UA-X',
    })
  })

  test('sem header x-forwarded-for → xForwardedFor é null', () => {
    const req = { ip: '1.2.3.4', headers: { 'user-agent': 'UA-X' } }

    expect(requestDiagnostics(req).xForwardedFor).toBeNull()
  })

  test('sem header user-agent → userAgent é string vazia', () => {
    const req = { ip: '1.2.3.4', headers: {} }

    expect(requestDiagnostics(req).userAgent).toBe('')
  })
})

// ─── requireAuth — logging diagnóstico ─────────────────────────────────────

describe('requireAuth — logging diagnóstico', () => {
  const VALID_FP = sessionFingerprint({ ip: VALID_IP, headers: { 'user-agent': VALID_UA } })

  function makeValidReq(sessionOverrides = {}) {
    return {
      ip: VALID_IP,
      headers: { 'user-agent': VALID_UA },
      sessionID: 'sess-abc-123',
      session: {
        usuarioId: 1,
        fingerprint: VALID_FP,
        loginAt: Date.now(),
        destroy: jest.fn(cb => cb && cb()),
        ...sessionOverrides,
      },
    }
  }

  function makeRes() {
    return { redirect: jest.fn() }
  }

  let warnSpy

  beforeEach(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {})
  })

  afterEach(() => {
    warnSpy.mockRestore()
  })

  test('sem req.session.usuarioId → redireciona para /login sem chamar console.warn', () => {
    const res = makeRes()
    const next = jest.fn()
    const req = makeValidReq({ usuarioId: undefined })

    requireAuth(req, res, next)

    expect(res.redirect).toHaveBeenCalledWith('/login')
    expect(next).not.toHaveBeenCalled()
    expect(warnSpy).not.toHaveBeenCalled()
  })

  test('fingerprint não bate → console.warn com mensagem e contexto, sessão destruída e redireciona', () => {
    const res = makeRes()
    const next = jest.fn()
    const req = makeValidReq({ fingerprint: 'fingerprint_falso_de_outro_dispositivo' })

    requireAuth(req, res, next)

    expect(warnSpy).toHaveBeenCalledTimes(1)

    const [msg, ctx] = warnSpy.mock.calls[0]
    expect(msg).toEqual(expect.stringContaining('sessão destruída'))
    expect(msg.toLowerCase()).toEqual(expect.stringContaining('fingerprint'))

    expect(ctx).toEqual(
      expect.objectContaining({
        sessionId: 'sess-abc-123',
        usuarioId: 1,
        atual: expect.anything(),
        fingerprintSalvo: 'fingerprint_falso_de_outro_dispositivo',
        fingerprintAtual: VALID_FP,
      })
    )

    expect(req.session.destroy).toHaveBeenCalled()
    expect(res.redirect).toHaveBeenCalledWith('/login')
    expect(next).not.toHaveBeenCalled()
  })

  test('timeout absoluto estourado → console.warn com mensagem e contexto, sessão destruída e redireciona', () => {
    const res = makeRes()
    const next = jest.fn()
    const loginAtAntigo = Date.now() - 9 * 3600000 // 9h atrás
    const req = makeValidReq({ loginAt: loginAtAntigo })

    requireAuth(req, res, next)

    expect(warnSpy).toHaveBeenCalledTimes(1)

    const [msg, ctx] = warnSpy.mock.calls[0]
    expect(msg.toLowerCase()).toEqual(expect.stringContaining('timeout'))

    expect(ctx).toEqual(
      expect.objectContaining({
        sessionId: 'sess-abc-123',
        usuarioId: 1,
        loginAt: loginAtAntigo,
        agora: expect.any(Number),
        decorridoMs: expect.any(Number),
      })
    )

    expect(req.session.destroy).toHaveBeenCalled()
    expect(res.redirect).toHaveBeenCalledWith('/login')
    expect(next).not.toHaveBeenCalled()
  })

  test('sessão totalmente válida → chama next() sem console.warn', () => {
    const next = jest.fn()
    const req = makeValidReq()

    requireAuth(req, makeRes(), next)

    expect(next).toHaveBeenCalledTimes(1)
    expect(warnSpy).not.toHaveBeenCalled()
  })
})

// ─── clientIp ──────────────────────────────────────────────────────────────
// Fingerprint de sessão atrás de proxy (Render + Cloudflare): req.ip resolve
// pro balanceador interno (muda a cada requisição) em vez do IP real do
// cliente (primeira posição de X-Forwarded-For, estável). Ver docs/specs/
// fingerprint-sessao-atras-de-proxy/.

describe('clientIp', () => {
  test('X-Forwarded-For com múltiplos hops → retorna o primeiro IP (sem espaço)', () => {
    const req = { ip: '169.254.1.1', headers: { 'x-forwarded-for': '1.2.3.4, 5.6.7.8, 9.10.11.12' } }
    expect(clientIp(req)).toBe('1.2.3.4')
  })

  test('X-Forwarded-For sem espaço após a vírgula → retorna o primeiro IP', () => {
    const req = { ip: '169.254.1.1', headers: { 'x-forwarded-for': '1.2.3.4,5.6.7.8' } }
    expect(clientIp(req)).toBe('1.2.3.4')
  })

  test('X-Forwarded-For com espaços extras → retorna o primeiro IP aparado', () => {
    const req = { ip: '169.254.1.1', headers: { 'x-forwarded-for': ' 1.2.3.4 , 5.6.7.8' } }
    expect(clientIp(req)).toBe('1.2.3.4')
  })

  test('sem header X-Forwarded-For → usa req.ip (REQ-2)', () => {
    const req = { ip: '127.0.0.1', headers: {} }
    expect(clientIp(req)).toBe('127.0.0.1')
  })

  test('X-Forwarded-For vazio → cai para req.ip (REQ-3)', () => {
    const req = { ip: '127.0.0.1', headers: { 'x-forwarded-for': '' } }
    expect(clientIp(req)).toBe('127.0.0.1')
  })

  test('X-Forwarded-For só com espaços → cai para req.ip (REQ-3)', () => {
    const req = { ip: '127.0.0.1', headers: { 'x-forwarded-for': '   ' } }
    expect(clientIp(req)).toBe('127.0.0.1')
  })

  test('X-Forwarded-For com primeiro segmento vazio (",1.2.3.4") → cai para req.ip (REQ-3)', () => {
    const req = { ip: '127.0.0.1', headers: { 'x-forwarded-for': ',1.2.3.4' } }
    expect(clientIp(req)).toBe('127.0.0.1')
  })
})

// ─── clientIp — consistência entre sessionFingerprint e requestDiagnostics ──
// REQ-4: a mesma função de resolução de IP deve ser usada nos dois lugares.

describe('clientIp — consistência (REQ-4)', () => {
  test('clientIp(req) é exatamente o valor usado em requestDiagnostics(req).ip', () => {
    const req = {
      ip: '169.254.1.1',
      headers: {
        'x-forwarded-for': '1.2.3.4, 5.6.7.8, 9.10.11.12',
        'user-agent': 'Chrome/100',
      },
    }

    expect(requestDiagnostics(req).ip).toBe(clientIp(req))
  })

  test('sessionFingerprint muda quando o primeiro IP de X-Forwarded-For muda (mesmo UA)', () => {
    const reqA = { ip: '169.254.1.1', headers: { 'x-forwarded-for': 'A, proxy1', 'user-agent': 'Chrome/100' } }
    const reqB = { ip: '169.254.1.1', headers: { 'x-forwarded-for': 'B, proxy1', 'user-agent': 'Chrome/100' } }

    expect(sessionFingerprint(reqA)).not.toBe(sessionFingerprint(reqB))
  })
})
