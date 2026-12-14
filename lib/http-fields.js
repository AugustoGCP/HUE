const { ValidationError } = require('./errors')

/**
 * Coage um campo de texto vindo do corpo da requisição.
 * - string            → value.trim()
 * - undefined / null   → '' (o service valida obrigatoriedade depois)
 * - qualquer outro tipo → lança ValidationError (vira HTTP 400 no catch do controller)
 *
 * @param {any} value
 * @param {string} label
 * @returns {string}
 */
function requireString(value, label) {
  if (typeof value === 'string') return value.trim()
  if (value === undefined || value === null) return ''
  throw new ValidationError(`${label} inválido.`)
}

module.exports = { requireString }
