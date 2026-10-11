const { AppError }         = require('../lib/errors')
const MedidasService       = require('../services/saude-medidas.service')
const MetasService         = require('../services/saude-metas.service')
const AlimentosService     = require('../services/saude-alimentos.service')
const ExerciciosCatService = require('../services/saude-exercicios-cat.service')
const ExerciciosService    = require('../services/saude-exercicios.service')
const RefeicoesService     = require('../services/saude-refeicoes.service')
const DashboardService     = require('../services/saude-dashboard.service')
const BancosService        = require('../services/bancos.service')

function _handle(res, e) {
  if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
  console.error(e)
  res.status(500).json({ erro: 'Erro interno.' })
}

// ─── Medidas Corporais ────────────────────────────────────────────────────────

async function listarMedidas(req, res) {
  try { res.json(await MedidasService.listar()) } catch (e) { _handle(res, e) }
}

async function criarMedida(req, res) {
  try { res.status(201).json(await MedidasService.criar(req.body)) } catch (e) { _handle(res, e) }
}

async function atualizarMedida(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try { res.json(await MedidasService.atualizar(id, req.body)) } catch (e) { _handle(res, e) }
}

async function removerMedida(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try { await MedidasService.remover(id); res.json({ ok: true }) } catch (e) { _handle(res, e) }
}

// ─── Metas de Saúde ──────────────────────────────────────────────────────────

async function listarMetas(req, res) {
  try { res.json(await MetasService.listar()) } catch (e) { _handle(res, e) }
}

async function criarMeta(req, res) {
  try { res.status(201).json(await MetasService.criar(req.body)) } catch (e) { _handle(res, e) }
}

async function atualizarMeta(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try { res.json(await MetasService.atualizar(id, req.body)) } catch (e) { _handle(res, e) }
}

async function removerMeta(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try { await MetasService.remover(id); res.json({ ok: true }) } catch (e) { _handle(res, e) }
}

// ─── Alimentos ────────────────────────────────────────────────────────────────

async function listarAlimentos(req, res) {
  try {
    const { q } = req.query
    const items = q ? await AlimentosService.buscar(q) : await AlimentosService.listar()
    res.json(items)
  } catch (e) { _handle(res, e) }
}

async function criarAlimento(req, res) {
  try { res.status(201).json(await AlimentosService.criar(req.body)) } catch (e) { _handle(res, e) }
}

async function atualizarAlimento(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try { res.json(await AlimentosService.atualizar(id, req.body)) } catch (e) { _handle(res, e) }
}

async function removerAlimento(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try { await AlimentosService.remover(id); res.json({ ok: true }) } catch (e) { _handle(res, e) }
}

// ─── Catálogo de Exercícios ───────────────────────────────────────────────────

async function listarExerciciosCat(req, res) {
  try { res.json(await ExerciciosCatService.listar()) } catch (e) { _handle(res, e) }
}

async function criarExercicioCat(req, res) {
  try { res.status(201).json(await ExerciciosCatService.criar(req.body)) } catch (e) { _handle(res, e) }
}

async function atualizarExercicioCat(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try { res.json(await ExerciciosCatService.atualizar(id, req.body)) } catch (e) { _handle(res, e) }
}

async function removerExercicioCat(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try { await ExerciciosCatService.remover(id); res.json({ ok: true }) } catch (e) { _handle(res, e) }
}

// ─── Exercícios (log diário) ──────────────────────────────────────────────────

async function listarExercicios(req, res) {
  const { data } = req.query
  if (!data) return res.status(400).json({ erro: 'data obrigatória.' })
  try { res.json(await ExerciciosService.listarDia(data)) } catch (e) { _handle(res, e) }
}

async function criarExercicio(req, res) {
  try { res.status(201).json(await ExerciciosService.criar(req.body)) } catch (e) { _handle(res, e) }
}

async function removerExercicio(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try { await ExerciciosService.remover(id); res.json({ ok: true }) } catch (e) { _handle(res, e) }
}

// ─── Refeições ────────────────────────────────────────────────────────────────

async function listarRefeicoes(req, res) {
  const { data } = req.query
  if (!data) return res.status(400).json({ erro: 'data obrigatória.' })
  try { res.json(await RefeicoesService.listarDia(data)) } catch (e) { _handle(res, e) }
}

async function criarRefeicao(req, res) {
  try { res.status(201).json(await RefeicoesService.criar(req.body)) } catch (e) { _handle(res, e) }
}

async function removerRefeicao(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })
  try { await RefeicoesService.remover(id); res.json({ ok: true }) } catch (e) { _handle(res, e) }
}

// ─── Dashboard (view) ─────────────────────────────────────────────────────────

async function viewDashboard(req, res) {
  try {
    const data    = req.query.data || new Date().toISOString().slice(0, 10)
    const resumo  = await DashboardService.resumoDia(data)
    const medidas = await MedidasService.ultimas30Dias()
    res.render('saude/dashboard', { title: 'Saúde', active: 'saude-dashboard', resumo, medidas, data })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar dashboard de saúde.')
  }
}

async function viewDiario(req, res) {
  try {
    const data    = req.query.data || new Date().toISOString().slice(0, 10)
    const resumo  = await DashboardService.resumoDia(data)
    const [alimentos, exerciciosCat, bancos] = await Promise.all([
      AlimentosService.listar(),
      ExerciciosCatService.listar(),
      BancosService.listar()
    ])
    res.render('saude/diario', {
      title: 'Diário de Saúde', active: 'saude-diario',
      resumo, alimentos, exerciciosCat, bancos, data
    })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar diário.')
  }
}

async function viewEvolucao(req, res) {
  try {
    const medidas = await MedidasService.listar()
    const meta    = await MetasService.getAtiva()
    res.render('saude/evolucao', { title: 'Evolução Corporal', active: 'saude-evolucao', medidas, meta })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar evolução.')
  }
}

// ─── API resumo do dia ────────────────────────────────────────────────────────

async function apiResumoDia(req, res) {
  const { data } = req.query
  if (!data) return res.status(400).json({ erro: 'data obrigatória.' })
  try { res.json(await DashboardService.resumoDia(data)) } catch (e) { _handle(res, e) }
}

module.exports = {
  // views
  viewDashboard, viewDiario, viewEvolucao,
  // api resumo
  apiResumoDia,
  // medidas
  listarMedidas, criarMedida, atualizarMedida, removerMedida,
  // metas
  listarMetas, criarMeta, atualizarMeta, removerMeta,
  // alimentos
  listarAlimentos, criarAlimento, atualizarAlimento, removerAlimento,
  // exercicios cat
  listarExerciciosCat, criarExercicioCat, atualizarExercicioCat, removerExercicioCat,
  // exercicios log
  listarExercicios, criarExercicio, removerExercicio,
  // refeicoes
  listarRefeicoes, criarRefeicao, removerRefeicao
}
