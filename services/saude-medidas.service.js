const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')

function _parseDecimal(val, campo) {
  if (val === undefined || val === null || String(val).trim() === '') return null
  const n = parseFloat(String(val).replace(',', '.'))
  if (isNaN(n)) throw new ValidationError(`${campo} inválido.`)
  return n
}

// ─── Cálculos derivados ───────────────────────────────────────────────────────

function calcMassaMagra(peso, gordura) {
  if (peso == null || gordura == null) return null
  return parseFloat((Number(peso) * (1 - Number(gordura) / 100)).toFixed(2))
}

function calcIMC(peso, altura) {
  if (peso == null || altura == null || Number(altura) <= 0) return null
  const alturaM = Number(altura) / 100
  return parseFloat((Number(peso) / (alturaM * alturaM)).toFixed(2))
}

/**
 * Estimativa de % gordura pela fórmula da Marinha dos EUA (homens).
 * Requer: cintura, pescoço e altura (todos em cm).
 * Fórmula: % = 495 / (1.0324 − 0.19077 × log10(cintura − pescoco) + 0.15456 × log10(altura)) − 450
 */
function calcGorduraNavy(cintura, pescoco, altura) {
  if (cintura == null || pescoco == null || altura == null) return null
  const c = Number(cintura)
  const p = Number(pescoco)
  const a = Number(altura)
  if (c <= p || a <= 0) return null
  const val = 495 / (1.0324 - 0.19077 * Math.log10(c - p) + 0.15456 * Math.log10(a)) - 450
  if (!isFinite(val) || val < 0 || val > 80) return null
  return parseFloat(val.toFixed(2))
}

function labelIMC(imc) {
  if (imc == null) return null
  if (imc < 18.5) return 'Abaixo do peso'
  if (imc < 25)   return 'Peso normal'
  if (imc < 30)   return 'Sobrepeso'
  if (imc < 35)   return 'Obesidade I'
  if (imc < 40)   return 'Obesidade II'
  return 'Obesidade III'
}

// ─── Formatação ───────────────────────────────────────────────────────────────

const CAMPOS_DECIMAL = [
  'peso', 'altura', 'gordura', 'cintura', 'pescoco',
  'peito', 'coxa', 'bracoRelaxado', 'bracoContraido'
]

function _fmt(m) {
  const out = { ...m }
  for (const c of CAMPOS_DECIMAL) {
    out[c] = m[c] != null ? Number(m[c]) : null
  }
  out.massaMagra    = calcMassaMagra(out.peso, out.gordura)
  out.imc           = calcIMC(out.peso, out.altura)
  out.labelIMC      = labelIMC(out.imc)
  out.gorduraNavy   = out.gordura == null
    ? calcGorduraNavy(out.cintura, out.pescoco, out.altura)
    : null  // se gordura foi medida diretamente, não sobrescreve com estimativa
  return out
}

// ─── Queries ──────────────────────────────────────────────────────────────────

async function listar() {
  const items = await prisma.medidaCorporal.findMany({ orderBy: [{ data: 'desc' }, { id: 'desc' }] })
  return items.map(_fmt)
}

async function ultima() {
  const m = await prisma.medidaCorporal.findFirst({ orderBy: [{ data: 'desc' }, { id: 'desc' }] })
  return m ? _fmt(m) : null
}

async function criar({ data, peso, altura, gordura, cintura, pescoco, peito, coxa, bracoRelaxado, bracoContraido, observacao }) {
  if (!data) throw new ValidationError('Data obrigatória.')
  const pesoN    = _parseDecimal(peso, 'Peso')
  if (pesoN == null || pesoN <= 0) throw new ValidationError('Peso obrigatório e deve ser maior que zero.')
  const alturaaN  = _parseDecimal(altura, 'Altura')
  if (alturaaN != null && (alturaaN <= 0 || alturaaN > 300)) throw new ValidationError('Altura deve estar entre 1 e 300 cm.')
  const gorduraN  = _parseDecimal(gordura, 'Gordura')
  if (gorduraN != null && (gorduraN < 0 || gorduraN > 100)) throw new ValidationError('Gordura deve estar entre 0 e 100%.')
  const dataObj   = new Date(data)
  if (isNaN(dataObj.getTime())) throw new ValidationError('Data inválida.')

  const m = await prisma.medidaCorporal.create({
    data: {
      data: dataObj,
      peso:          pesoN,
      altura:        alturaaN,
      gordura:       gorduraN,
      cintura:       _parseDecimal(cintura, 'Cintura'),
      pescoco:       _parseDecimal(pescoco, 'Pescoço'),
      peito:         _parseDecimal(peito, 'Peito'),
      coxa:          _parseDecimal(coxa, 'Coxa'),
      bracoRelaxado: _parseDecimal(bracoRelaxado, 'Braço relaxado'),
      bracoContraido:_parseDecimal(bracoContraido, 'Braço contraído'),
      observacao:    observacao || null
    }
  })
  return _fmt(m)
}

async function atualizar(id, { data, peso, altura, gordura, cintura, pescoco, peito, coxa, bracoRelaxado, bracoContraido, observacao }) {
  const pesoN    = _parseDecimal(peso, 'Peso')
  if (pesoN != null && pesoN <= 0) throw new ValidationError('Peso deve ser maior que zero.')
  const alturaaN  = _parseDecimal(altura, 'Altura')
  if (alturaaN != null && (alturaaN <= 0 || alturaaN > 300)) throw new ValidationError('Altura deve estar entre 1 e 300 cm.')
  const gorduraN  = _parseDecimal(gordura, 'Gordura')
  if (gorduraN != null && (gorduraN < 0 || gorduraN > 100)) throw new ValidationError('Gordura deve estar entre 0 e 100%.')

  try {
    const m = await prisma.medidaCorporal.update({
      where: { id },
      data: {
        data:          data ? new Date(data) : undefined,
        peso:          pesoN    ?? undefined,
        altura:        alturaaN,
        gordura:       gorduraN,
        cintura:       _parseDecimal(cintura, 'Cintura'),
        pescoco:       _parseDecimal(pescoco, 'Pescoço'),
        peito:         _parseDecimal(peito, 'Peito'),
        coxa:          _parseDecimal(coxa, 'Coxa'),
        bracoRelaxado: _parseDecimal(bracoRelaxado, 'Braço relaxado'),
        bracoContraido:_parseDecimal(bracoContraido, 'Braço contraído'),
        observacao:    observacao !== undefined ? (observacao || null) : undefined
      }
    })
    return _fmt(m)
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Medida não encontrada.')
    throw e
  }
}

async function remover(id) {
  try {
    await prisma.medidaCorporal.delete({ where: { id } })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Medida não encontrada.')
    throw e
  }
}

async function ultimas30Dias() {
  const inicio = new Date()
  inicio.setDate(inicio.getDate() - 30)
  const items = await prisma.medidaCorporal.findMany({
    where:   { data: { gte: inicio } },
    orderBy: [{ data: 'asc' }, { id: 'asc' }]
  })
  return items.map(_fmt)
}

module.exports = {
  listar, ultima, criar, atualizar, remover, ultimas30Dias,
  calcMassaMagra, calcIMC, calcGorduraNavy, labelIMC
}
