const BancosService           = require('../services/bancos.service')
const ReceitasService         = require('../services/receitas.service')
const CategoriasService       = require('../services/categorias.service')
const FormasPagamentoService  = require('../services/formas-pagamento.service')
const MercadosService         = require('../services/mercados.service')
const ProdutosService         = require('../services/produtos.service')
const CartoesService          = require('../services/cartoes.service')
const AlimentosService        = require('../services/saude-alimentos.service')
const ExerciciosCatService    = require('../services/saude-exercicios-cat.service')

async function paginaFinanceiro(req, res) {
  try {
    const [bancos, receitas, categorias, formasPagamento, cartoes] = await Promise.all([
      BancosService.listar(),
      ReceitasService.listar(),
      CategoriasService.listar(),
      FormasPagamentoService.listar(),
      CartoesService.listar()
    ])
    res.render('cadastro/financeiro', {
      title:   'Cadastro Financeiro',
      active:  'cadastro-financeiro',
      bancos,
      receitas,
      categorias,
      formasPagamento,
      cartoes
    })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar cadastro financeiro.')
  }
}

async function paginaMercado(req, res) {
  try {
    const [mercados, produtos] = await Promise.all([
      MercadosService.listar(),
      ProdutosService.listar()
    ])
    res.render('cadastro/mercado', {
      title:   'Cadastro Mercado',
      active:  'cadastro-mercado',
      mercados,
      produtos
    })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar cadastro mercado.')
  }
}

async function paginaSaude(req, res) {
  try {
    const [alimentos, exerciciosCat] = await Promise.all([
      AlimentosService.listar(),
      ExerciciosCatService.listar()
    ])
    res.render('cadastro/saude', {
      title:         'Cadastro Saúde',
      active:        'cadastro-saude',
      alimentos,
      exerciciosCat
    })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar cadastro saúde.')
  }
}

module.exports = { paginaFinanceiro, paginaMercado, paginaSaude }
