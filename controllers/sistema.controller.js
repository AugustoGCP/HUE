const SistemaService  = require('../services/sistema.service')
const WhatsappClient  = require('../whatsapp/client')
const { AppError }    = require('../lib/errors')

async function paginaSistema(req, res) {
  try {
    const [numero, ativo, alertaDias] = await Promise.all([
      SistemaService.getNumeroAutorizado(),
      SistemaService.isAtivo(),
      SistemaService.getAlertaDias()
    ])

    res.render('sistema/index', {
      title:      'Sistema',
      active:     'sistema',
      numero:     numero || '',
      ativo,
      alertaDias,
      status:     WhatsappClient.getStatus()
    })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar configurações do sistema.')
  }
}

async function salvarNumero(req, res) {
  try {
    await SistemaService.setNumeroAutorizado(req.body.numero)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro ao salvar número.' })
  }
}

async function salvarAlertaDias(req, res) {
  try {
    await SistemaService.setAlertaDias(req.body.dias)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro ao salvar configuração.' })
  }
}

async function toggleAtivo(req, res) {
  try {
    const atual = await SistemaService.isAtivo()
    await SistemaService.setAtivo(!atual)
    res.json({ ok: true, ativo: !atual })
  } catch (e) {
    console.error(e)
    res.status(500).json({ erro: 'Erro ao alterar estado do bot.' })
  }
}

async function getStatus(req, res) {
  const status = WhatsappClient.getStatus()
  const qr     = WhatsappClient.getQR()
  res.json({ status, qr })
}

async function desconectar(req, res) {
  try {
    await WhatsappClient.desconectar()
    res.json({ ok: true })
  } catch (e) {
    console.error(e)
    res.status(500).json({ erro: 'Erro ao desconectar.' })
  }
}

async function reconectar(req, res) {
  try {
    await WhatsappClient.reconectar()
    res.json({ ok: true })
  } catch (e) {
    console.error(e)
    res.status(500).json({ erro: 'Erro ao reconectar.' })
  }
}

module.exports = { paginaSistema, salvarNumero, salvarAlertaDias, toggleAtivo, getStatus, desconectar, reconectar }
