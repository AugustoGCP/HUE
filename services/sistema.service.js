const prisma = require('../lib/prisma')
const { ValidationError } = require('../lib/errors')

// ─── Acesso genérico às configs ───────────────────────────────────────────────

async function getConfig(chave) {
  const cfg = await prisma.configSistema.findUnique({ where: { chave } })
  return cfg ? cfg.valor : null
}

async function setConfig(chave, valor) {
  return prisma.configSistema.upsert({
    where:  { chave },
    create: { chave, valor: String(valor) },
    update: { valor: String(valor) }
  })
}

// ─── WhatsApp — número autorizado ────────────────────────────────────────────

async function getNumeroAutorizado() {
  return getConfig('whatsapp_numero')
}

async function setNumeroAutorizado(numero) {
  if (!numero || !String(numero).trim()) throw new ValidationError('Número obrigatório.')

  // Remove tudo que não é dígito
  const clean = String(numero).replace(/\D/g, '')
  if (clean.length < 10 || clean.length > 15) {
    throw new ValidationError('Número inválido. Use o formato internacional sem + (ex: 5511999999999).')
  }

  return setConfig('whatsapp_numero', clean)
}

// ─── WhatsApp — bot ativo ────────────────────────────────────────────────────

async function isAtivo() {
  const val = await getConfig('whatsapp_ativo')
  return val === 'true'
}

async function setAtivo(ativo) {
  return setConfig('whatsapp_ativo', ativo ? 'true' : 'false')
}

// ─── Alerta de vencimento — dias de aviso ────────────────────────────────────

async function getAlertaDias() {
  const val = await getConfig('whatsapp_alerta_dias')
  return val !== null ? parseInt(val) : 3
}

async function setAlertaDias(dias) {
  const n = parseInt(dias)
  if (isNaN(n) || n < 0 || n > 30) {
    throw new ValidationError('Dias de antecedência deve ser entre 0 e 30.')
  }
  return setConfig('whatsapp_alerta_dias', n)
}

module.exports = {
  getConfig,
  setConfig,
  getNumeroAutorizado,
  setNumeroAutorizado,
  isAtivo,
  setAtivo,
  getAlertaDias,
  setAlertaDias
}
