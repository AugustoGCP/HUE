const { AppError }         = require('../lib/errors')
const { requireString }    = require('../lib/http-fields')
const CategoriasService    = require('../services/categorias.service')

async function criar(req, res) {
  try {
    const nome = requireString(req.body.nome, 'Nome')
    const categoria = await CategoriasService.criar(nome)
    res.status(201).json(categoria)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function atualizar(req, res) {
  const id   = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try {
    const nome = requireString(req.body.nome, 'Nome')
    const categoria = await CategoriasService.atualizar(id, nome)
    res.json(categoria)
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
    await CategoriasService.remover(id)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

module.exports = { criar, atualizar, remover }
