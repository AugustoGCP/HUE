const { AppError }    = require('../lib/errors')
const BancosService   = require('../services/bancos.service')

async function criar(req, res) {
  const nome = (req.body.nome || '').trim()
  try {
    const banco = await BancosService.criar(nome)
    res.status(201).json(banco)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function atualizar(req, res) {
  const id   = parseInt(req.params.id)
  const nome = (req.body.nome || '').trim()
  try {
    const banco = await BancosService.atualizar(id, nome)
    res.json(banco)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function remover(req, res) {
  const id = parseInt(req.params.id)
  try {
    await BancosService.remover(id)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

module.exports = { criar, atualizar, remover }
