const { AppError }     = require('../lib/errors')
const ComprasService   = require('../services/compras.service')

async function criar(req, res) {
  const { mercadoId, bancoId, formaPagamento, data, itens } = req.body
  try {
    const compra = await ComprasService.criar({ mercadoId, bancoId, formaPagamento, data, itens })
    res.status(201).json(compra)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function remover(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try {
    await ComprasService.remover(id)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

module.exports = { criar, remover }
