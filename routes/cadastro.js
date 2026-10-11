const router = require('express').Router()
const { csrfMiddleware }         = require('../lib/csrf')
const CadastroController         = require('../controllers/cadastro.controller')
const BancosController           = require('../controllers/bancos.controller')
const ReceitasController         = require('../controllers/receitas.controller')
const CategoriasController       = require('../controllers/categorias.controller')
const FormasPagamentoController  = require('../controllers/formas-pagamento.controller')
const MercadosController         = require('../controllers/mercados.controller')
const ProdutosController         = require('../controllers/produtos.controller')
const CartoesController          = require('../controllers/cartoes.controller')

router.use(csrfMiddleware)

router.get('/financeiro', CadastroController.paginaFinanceiro)
router.get('/mercado',    CadastroController.paginaMercado)
router.get('/saude',      CadastroController.paginaSaude)

router.post('/api/bancos',       BancosController.criar)
router.put('/api/bancos/:id',    BancosController.atualizar)
router.delete('/api/bancos/:id', BancosController.remover)

router.post('/api/receitas',          ReceitasController.criar)
router.put('/api/receitas/:id',       ReceitasController.atualizar)
router.delete('/api/receitas/:id',    ReceitasController.desativar)

router.post('/api/categorias',        CategoriasController.criar)
router.put('/api/categorias/:id',     CategoriasController.atualizar)
router.delete('/api/categorias/:id',  CategoriasController.remover)

router.post('/api/formas-pagamento',        FormasPagamentoController.criar)
router.put('/api/formas-pagamento/:id',     FormasPagamentoController.atualizar)
router.delete('/api/formas-pagamento/:id',  FormasPagamentoController.remover)

router.post('/api/mercados',          MercadosController.criar)
router.put('/api/mercados/:id',       MercadosController.atualizar)
router.delete('/api/mercados/:id',    MercadosController.remover)

router.post('/api/produtos',          ProdutosController.criar)
router.put('/api/produtos/:id',       ProdutosController.atualizar)
router.delete('/api/produtos/:id',    ProdutosController.remover)

router.post('/api/cartoes',       CartoesController.criarCartao)
router.delete('/api/cartoes/:id', CartoesController.removerCartao)

module.exports = router
