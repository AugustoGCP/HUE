const router                  = require('express').Router()
const { csrfMiddleware }      = require('../lib/csrf')
const DespencaController      = require('../controllers/despenca.controller')
const ComprasController       = require('../controllers/compras.controller')
const DespencaService         = require('../services/despenca.service')
const ComprasService          = require('../services/compras.service')
const ProdutosService         = require('../services/produtos.service')
const MercadosService         = require('../services/mercados.service')
const BancosService           = require('../services/bancos.service')
const FormasPagamentoService  = require('../services/formas-pagamento.service')

// ─── Views ────────────────────────────────────────────────────────────────────

router.get('/dashboard', (req, res) => {
  res.render('mercado/dashboard', { title: 'Dashboard Mercado', active: 'mercado-dashboard' })
})

router.get('/despenca', async (req, res) => {
  try {
    const [itens, produtos] = await Promise.all([
      DespencaService.listar(),
      ProdutosService.listar()
    ])
    res.render('mercado/despenca', { title: 'Despença', active: 'despenca', itens, produtos })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar despença.')
  }
})

router.get('/compras', async (req, res) => {
  try {
    const [compras, mercados, produtos, bancos, formasPagamento] = await Promise.all([
      ComprasService.listar(),
      MercadosService.listar(),
      ProdutosService.listar(),
      BancosService.listar(),
      FormasPagamentoService.listar()
    ])
    res.render('mercado/compras', { title: 'Compras', active: 'compras', compras, mercados, produtos, bancos, formasPagamento })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar compras.')
  }
})

// ─── API Despença ─────────────────────────────────────────────────────────────

router.post('/api/despenca',                csrfMiddleware, DespencaController.adicionar)
router.patch('/api/despenca/:id/subtrair',  csrfMiddleware, DespencaController.subtrair)
router.put('/api/despenca/:id',             csrfMiddleware, DespencaController.atualizar)
router.delete('/api/despenca/:id',          csrfMiddleware, DespencaController.remover)

// ─── API Compras ──────────────────────────────────────────────────────────────

router.post('/api/compras',        csrfMiddleware, ComprasController.criar)
router.delete('/api/compras/:id',  csrfMiddleware, ComprasController.remover)

module.exports = router
