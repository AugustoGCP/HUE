const { AppError }      = require('../lib/errors')
const ReceitasService   = require('../services/receitas.service')

async function criar(req, res) {
  const dados = {
    descricao:   (req.body.descricao || '').trim(),
    valor:       parseFloat(req.body.valor),
    recorrencia: req.body.recorrencia,
    diaReceb:    parseInt(req.body.diaReceb),
    bancoId:     parseInt(req.body.bancoId)
  }
  try {
    const receita = await ReceitasService.criar(dados)
    res.status(201).json(receita)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function atualizar(req, res) {
  const id    = parseInt(req.params.id)
  const dados = {
    descricao:   (req.body.descricao || '').trim(),
    valor:       parseFloat(req.body.valor),
    recorrencia: req.body.recorrencia,
    diaReceb:    parseInt(req.body.diaReceb),
    bancoId:     parseInt(req.body.bancoId)
  }
  try {
    const receita = await ReceitasService.atualizar(id, dados)
    res.json(receita)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function desativar(req, res) {
  const id = parseInt(req.params.id)
  try {
    await ReceitasService.desativar(id)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

module.exports = { criar, atualizar, desativar }
