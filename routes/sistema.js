const express    = require('express')
const router     = express.Router()
const { csrfMiddleware } = require('../lib/csrf')
const Controller = require('../controllers/sistema.controller')

router.get('/',                           Controller.paginaSistema)
router.post('/numero',      csrfMiddleware, Controller.salvarNumero)
router.post('/alerta-dias', csrfMiddleware, Controller.salvarAlertaDias)
router.post('/toggle',      csrfMiddleware, Controller.toggleAtivo)
router.post('/desconectar', csrfMiddleware, Controller.desconectar)
router.post('/reconectar',  csrfMiddleware, Controller.reconectar)
router.get('/api/status',                 Controller.getStatus)

module.exports = router
