const router = require('express').Router()
const { rateLimit } = require('express-rate-limit')
const AuthController = require('../controllers/auth.controller')

const loginLimiter = rateLimit({
  windowMs:        15 * 60 * 1000,
  max:             10,
  standardHeaders: true,
  legacyHeaders:   false,
  message:         'Muitas tentativas. Tente novamente em 15 minutos.'
})

router.get('/login',  AuthController.loginPage)
router.post('/login', loginLimiter, AuthController.login)
router.get('/logout', AuthController.logout)

module.exports = router
