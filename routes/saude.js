const router     = require('express').Router()
const { csrfMiddleware } = require('../lib/csrf')
const C          = require('../controllers/saude.controller')

// ─── Views ────────────────────────────────────────────────────────────────────

router.get('/',         (req, res) => res.redirect('/saude/dashboard'))
router.get('/dashboard', C.viewDashboard)
router.get('/diario',    C.viewDiario)
router.get('/evolucao',  C.viewEvolucao)

// ─── API: resumo do dia ───────────────────────────────────────────────────────

router.get('/api/resumo',  C.apiResumoDia)

// ─── API: Medidas Corporais ───────────────────────────────────────────────────

router.get   ('/api/medidas',      C.listarMedidas)
router.post  ('/api/medidas',      csrfMiddleware, C.criarMedida)
router.put   ('/api/medidas/:id',  csrfMiddleware, C.atualizarMedida)
router.delete('/api/medidas/:id',  csrfMiddleware, C.removerMedida)

// ─── API: Metas de Saúde ──────────────────────────────────────────────────────

router.get   ('/api/metas',      C.listarMetas)
router.post  ('/api/metas',      csrfMiddleware, C.criarMeta)
router.put   ('/api/metas/:id',  csrfMiddleware, C.atualizarMeta)
router.delete('/api/metas/:id',  csrfMiddleware, C.removerMeta)

// ─── API: Alimentos ───────────────────────────────────────────────────────────

router.get   ('/api/alimentos',      C.listarAlimentos)   // ?q=termo
router.post  ('/api/alimentos',      csrfMiddleware, C.criarAlimento)
router.put   ('/api/alimentos/:id',  csrfMiddleware, C.atualizarAlimento)
router.delete('/api/alimentos/:id',  csrfMiddleware, C.removerAlimento)

// ─── API: Catálogo de Exercícios ──────────────────────────────────────────────

router.get   ('/api/exercicios-cat',      C.listarExerciciosCat)
router.post  ('/api/exercicios-cat',      csrfMiddleware, C.criarExercicioCat)
router.put   ('/api/exercicios-cat/:id',  csrfMiddleware, C.atualizarExercicioCat)
router.delete('/api/exercicios-cat/:id',  csrfMiddleware, C.removerExercicioCat)

// ─── API: Log de Exercícios ───────────────────────────────────────────────────

router.get   ('/api/exercicios',      C.listarExercicios)  // ?data=YYYY-MM-DD
router.post  ('/api/exercicios',      csrfMiddleware, C.criarExercicio)
router.delete('/api/exercicios/:id',  csrfMiddleware, C.removerExercicio)

// ─── API: Refeições ───────────────────────────────────────────────────────────

router.get   ('/api/refeicoes',      C.listarRefeicoes)   // ?data=YYYY-MM-DD
router.post  ('/api/refeicoes',      csrfMiddleware, C.criarRefeicao)
router.delete('/api/refeicoes/:id',  csrfMiddleware, C.removerRefeicao)

module.exports = router
