/**
 * Testes unitários — lib/http-fields.js → requireString(value, label)
 *
 * Contrato:
 * - string      → value.trim()
 * - undefined   → '' (não lança; obrigatoriedade é validada no service)
 * - null        → '' (idem)
 * - qualquer outro tipo (número, boolean, array, objeto, função)
 *                → lança ValidationError com message `${label} inválido.`
 *
 * ValidationError (lib/errors.js): statusCode === 400, instanceof AppError.
 * Sem banco, sem HTTP, sem controllers/services — apenas o helper puro.
 */

const { requireString }               = require('../../../lib/http-fields')
const { ValidationError, AppError }    = require('../../../lib/errors')

describe('requireString(value, label)', () => {
  describe('strings', () => {
    it('retorna string normal inalterada', () => {
      expect(requireString('Nubank', 'Nome')).toBe('Nubank')
    })

    it('remove espaços das bordas (trim)', () => {
      expect(requireString('  Caixa  ', 'Nome')).toBe('Caixa')
    })
  })

  describe('undefined / null → string vazia (não lança)', () => {
    it('undefined → \'\'', () => {
      expect(requireString(undefined, 'Nome')).toBe('')
    })

    it('null → \'\'', () => {
      expect(requireString(null, 'Nome')).toBe('')
    })
  })

  describe('tipos inválidos → ValidationError', () => {
    it('número lança ValidationError com message correta', () => {
      expect(() => requireString(123, 'Nome')).toThrow(ValidationError)
      expect(() => requireString(123, 'Nome')).toThrow('Nome inválido.')
    })

    it('boolean lança ValidationError', () => {
      expect(() => requireString(true, 'Nome')).toThrow(ValidationError)
    })

    it('array lança ValidationError', () => {
      expect(() => requireString(['x'], 'Nome')).toThrow(ValidationError)
    })

    it('objeto lança ValidationError com message correta', () => {
      expect(() => requireString({ a: 1 }, 'Nome')).toThrow(ValidationError)
      expect(() => requireString({ a: 1 }, 'Nome')).toThrow('Nome inválido.')
    })
  })

  describe('propriedades do erro lançado', () => {
    it('é instanceof ValidationError e AppError, com statusCode 400', () => {
      let erro
      try {
        requireString({}, 'Nome')
      } catch (e) {
        erro = e
      }
      expect(erro).toBeInstanceOf(ValidationError)
      expect(erro).toBeInstanceOf(AppError)
      expect(erro.statusCode).toBe(400)
      expect(erro.message).toBe('Nome inválido.')
    })
  })

  describe('a label é respeitada na mensagem', () => {
    it('requireString([], \'Unidade\') → message \'Unidade inválido.\'', () => {
      expect(() => requireString([], 'Unidade')).toThrow('Unidade inválido.')
    })
  })
})
