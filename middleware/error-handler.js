// Middleware de tratamento de erro central (Express, 4 argumentos).
// Nunca vaza stack trace nem detalhes internos ao cliente.
function errorHandler(err, req, res, next) {
  // JSON malformado do body-parser (express.json)
  if (err && (err.type === 'entity.parse.failed' || (err instanceof SyntaxError && 'body' in err))) {
    return res.status(400).json({ erro: 'Requisição inválida.' })
  }
  // Erros de domínio (AppError e subclasses têm statusCode)
  if (err && typeof err.statusCode === 'number') {
    return res.status(err.statusCode).json({ erro: err.message })
  }
  // Qualquer outro erro: resposta genérica, sem vazar detalhes/stack
  console.error(err)
  return res.status(500).json({ erro: 'Erro interno.' })
}

module.exports = { errorHandler }
