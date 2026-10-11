const { AppError }        = require('../lib/errors')
const CartoesService      = require('../services/cartoes.service')
const BancosService       = require('../services/bancos.service')
const CategoriasService   = require('../services/categorias.service')

async function paginaCartoes(req, res) {
  try {
    const [cartoes, bancos, categorias] = await Promise.all([
      CartoesService.listar(),
      BancosService.listar(),
      CategoriasService.listar()
    ])
    res.render('financeiro/cartoes', {
      title:      'Cartões de Crédito',
      active:     'cartoes',
      cartoes,
      bancos,
      categorias,
      mesAtual:   CartoesService.getMesAtual()
    })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar cartões.')
  }
}

async function criarCartao(req, res) {
  try {
    const cartao = await CartoesService.criar(req.body)
    res.status(201).json(cartao)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao criar cartão.' })
  }
}

async function removerCartao(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    await CartoesService.remover(id)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao remover cartão.' })
  }
}

async function getLancamentos(req, res) {
  const cartaoId = parseInt(req.params.id)
  if (isNaN(cartaoId)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    const lancamentos = await CartoesService.listarLancamentos(cartaoId)
    res.json(lancamentos)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function getFatura(req, res) {
  const cartaoId = parseInt(req.params.id)
  if (isNaN(cartaoId)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    const mes = CartoesService.getMesAtual()
    const [cartao, lancamentos] = await Promise.all([
      require('../lib/prisma').cartaoCredito.findUnique({ where: { id: cartaoId }, select: { limite: true } }),
      CartoesService.listarLancamentos(cartaoId)
    ])
    const faturaAtual       = CartoesService.calcularFatura(lancamentos, mes)
    const saldoComprometido = CartoesService.calcularSaldoComprometido(lancamentos, mes)
    const limiteDisponivel  = Number(cartao.limite) - saldoComprometido
    res.json({ faturaAtual, saldoComprometido, limiteDisponivel, mes })
  } catch (e) {
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function adicionarLancamento(req, res) {
  const cartaoId = parseInt(req.params.id)
  if (isNaN(cartaoId)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    const lancamento = await CartoesService.adicionarLancamento({ ...req.body, cartaoId })
    res.status(201).json(lancamento)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao adicionar lançamento.' })
  }
}

async function removerLancamento(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    await CartoesService.removerLancamento(id)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao remover lançamento.' })
  }
}

module.exports = { paginaCartoes, criarCartao, removerCartao, getLancamentos, getFatura, adicionarLancamento, removerLancamento }
