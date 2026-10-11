const router           = require('express').Router()
const DashboardService = require('../services/dashboard.service')

router.get('/', (req, res) => res.redirect('/dashboard'))

router.get('/dashboard', async (req, res) => {
  try {
    const dados = await DashboardService.resumo()
    res.render('dashboard', { title: 'Dashboard', active: 'dashboard', ...dados })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar dashboard.')
  }
})

module.exports = router
