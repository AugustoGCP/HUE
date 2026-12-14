const { AppError }    = require('../lib/errors')
const { requireString } = require('../lib/http-fields')
const ProdutosService = require('../services/produtos.service')

async function criar(req, res) {
  try {
    const nome    = requireString(req.body.nome,    'Nome')
    const unidade = requireString(req.body.unidade, 'Unidade')
    const produto = await ProdutosService.criar(nome, unidade)
    res.status(201).json(produto)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function atualizar(req, res) {
  const id      = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try {
    const nome    = requireString(req.body.nome,    'Nome')
    const unidade = requireString(req.body.unidade, 'Unidade')
    const produto = await ProdutosService.atualizar(id, nome, unidade)
    res.json(produto)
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
    await ProdutosService.remover(id)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

module.exports = { criar, atualizar, remover }
