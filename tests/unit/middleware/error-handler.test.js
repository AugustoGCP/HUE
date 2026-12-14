/**
 * Testes unitários — middleware/error-handler.js (M8)
 *
 * Contrato do errorHandler(err, req, res, next):
 *  - JSON malformado do body-parser (err.type === 'entity.parse.failed'
 *    OU SyntaxError com propriedade `body`) → 400 { erro: 'Requisição inválida.' }
 *  - AppError (err.statusCode definido) → status === err.statusCode, { erro: err.message }
 *  - Qualquer outro erro → 500 { erro: 'Erro interno.' }
 *  - NUNCA expõe stack trace nem a err.message de erros genéricos na resposta.
 *
 * Totalmente mockado — não requer servidor nem banco.
 */

const { errorHandler } = require('../../../middleware/error-handler')
const { ValidationError, NotFoundError, ConflictError, AppError } = require('../../../lib/errors')

function makeResReqNext() {
  const req  = {}
  const res  = { status: jest.fn().mockReturnThis(), json: jest.fn() }
  const next = jest.fn()
  return { req, res, next }
}

describe('errorHandler — JSON malformado (body-parser)', () => {
  test('SyntaxError com type=entity.parse.failed e body → 400 "Requisição inválida."', () => {
    const { req, res, next } = makeResReqNext()
    const err = Object.assign(new SyntaxError('Unexpected token'), {
      type: 'entity.parse.failed',
      body: '{bad',
    })

    errorHandler(err, req, res, next)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ erro: 'Requisição inválida.' })
  })

  test('SyntaxError apenas com propriedade body (sem type) → 400 "Requisição inválida."', () => {
    const { req, res, next } = makeResReqNext()
    const err = Object.assign(new SyntaxError('Unexpected end of JSON input'), {
      body: '{"a":',
    })

    errorHandler(err, req, res, next)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ erro: 'Requisição inválida.' })
  })

  test('erro com type=entity.parse.failed (sem ser SyntaxError) → 400', () => {
    const { req, res, next } = makeResReqNext()
    const err = Object.assign(new Error('parse failed'), { type: 'entity.parse.failed' })

    errorHandler(err, req, res, next)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ erro: 'Requisição inválida.' })
  })
})

describe('errorHandler — AppError com statusCode', () => {
  test('ValidationError (400) → status 400 e json com a própria message', () => {
    const { req, res, next } = makeResReqNext()
    const err = new ValidationError('campo X inválido')

    errorHandler(err, req, res, next)

    expect(res.status).toHaveBeenCalledWith(400)
    expect(res.json).toHaveBeenCalledWith({ erro: 'campo X inválido' })
  })

  test('NotFoundError (404) → status 404 e json com a própria message', () => {
    const { req, res, next } = makeResReqNext()
    const err = new NotFoundError('registro não encontrado')

    errorHandler(err, req, res, next)

    expect(res.status).toHaveBeenCalledWith(404)
    expect(res.json).toHaveBeenCalledWith({ erro: 'registro não encontrado' })
  })

  test('ConflictError (409) → status 409 e json com a própria message', () => {
    const { req, res, next } = makeResReqNext()
    const err = new ConflictError('conflito de recurso')

    errorHandler(err, req, res, next)

    expect(res.status).toHaveBeenCalledWith(409)
    expect(res.json).toHaveBeenCalledWith({ erro: 'conflito de recurso' })
  })

  test('AppError genérico com statusCode customizado → respeita o statusCode', () => {
    const { req, res, next } = makeResReqNext()
    const err = new AppError('acesso proibido', 403)

    errorHandler(err, req, res, next)

    expect(res.status).toHaveBeenCalledWith(403)
    expect(res.json).toHaveBeenCalledWith({ erro: 'acesso proibido' })
  })
})

describe('errorHandler — erro genérico (não-AppError)', () => {
  test('Error comum → 500 "Erro interno." sem vazar a message', () => {
    const { req, res, next } = makeResReqNext()
    const err = new Error('SEGREDO interno de stack')

    errorHandler(err, req, res, next)

    expect(res.status).toHaveBeenCalledWith(500)
    expect(res.json).toHaveBeenCalledWith({ erro: 'Erro interno.' })
  })

  test('não inclui a string secreta "SEGREDO" no corpo da resposta', () => {
    const { req, res, next } = makeResReqNext()
    const err = new Error('SEGREDO interno de stack')

    errorHandler(err, req, res, next)

    const jsonArg = res.json.mock.calls[0][0]
    expect(JSON.stringify(jsonArg)).not.toContain('SEGREDO')
  })

  test('não inclui stack trace no corpo da resposta', () => {
    const { req, res, next } = makeResReqNext()
    const err = new Error('boom')

    errorHandler(err, req, res, next)

    const jsonArg = res.json.mock.calls[0][0]
    expect(jsonArg).not.toHaveProperty('stack')
    expect(JSON.stringify(jsonArg)).not.toContain('at ')
  })
})
