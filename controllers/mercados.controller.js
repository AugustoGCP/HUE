const { AppError }      = require('../lib/errors')
const MercadosService   = require('../services/mercados.service')

async function criar(req, res) {
  const nome = (req.body.nome || '').trim()
  try {
    const mercado = await MercadosService.criar(nome)
    res.status(201).json(mercado)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function atualizar(req, res) {
  const id   = parseInt(req.params.id)
  const nome = (req.body.nome || '').trim()
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try {
    const mercado = await MercadosService.atualizar(id, nome)
    res.json(mercado)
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
    await MercadosService.remover(id)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

module.exports = { criar, atualizar, remover }
