const router = require('express').Router()
const { csrfMiddleware }    = require('../lib/csrf')
const FinanceiroController  = require('../controllers/financeiro.controller')
const CartoesController     = require('../controllers/cartoes.controller')

router.get('/contas-fixas',     FinanceiroController.contasFixas)
router.get('/contas-variaveis', FinanceiroController.contasVariaveis)
router.get('/contas-bancarias', FinanceiroController.contasBancarias)
router.get('/cartoes',          CartoesController.paginaCartoes)

router.get('/api/cartoes/:id/lancamentos',     CartoesController.getLancamentos)
router.get('/api/cartoes/:id/fatura',          CartoesController.getFatura)
router.post('/api/cartoes/:id/lancamentos',    csrfMiddleware, CartoesController.adicionarLancamento)
router.delete('/api/cartoes/lancamentos/:id',  csrfMiddleware, CartoesController.removerLancamento)

router.post('/api/receitas/:id/lancar',           csrfMiddleware, FinanceiroController.lancarReceita)
router.delete('/api/movimentacoes/:id',           csrfMiddleware, FinanceiroController.excluirMovimentacao)
router.put('/api/contas-bancarias/:id/conciliar', csrfMiddleware, FinanceiroController.conciliarConta)

router.post('/api/contas-fixas',              csrfMiddleware, FinanceiroController.criarContaFixa)
router.put('/api/contas-fixas/:id',           csrfMiddleware, FinanceiroController.atualizarContaFixa)
router.delete('/api/contas-fixas/:id',        csrfMiddleware, FinanceiroController.removerContaFixa)
router.patch('/api/contas-fixas/:id/baixa',   csrfMiddleware, FinanceiroController.darBaixaContaFixa)

router.post('/api/contas-variaveis',              csrfMiddleware, FinanceiroController.criarContaVariavel)
router.put('/api/contas-variaveis/:id',            csrfMiddleware, FinanceiroController.atualizarContaVariavel)
router.delete('/api/contas-variaveis/:id',         csrfMiddleware, FinanceiroController.removerContaVariavel)
router.patch('/api/contas-variaveis/:id/baixa',    csrfMiddleware, FinanceiroController.darBaixaContaVariavel)

module.exports = router
