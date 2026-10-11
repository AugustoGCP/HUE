const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')

function _parseDecimal(val) {
  if (val === undefined || val === null || String(val).trim() === '') return null
  const n = parseFloat(String(val).replace(',', '.'))
  return isNaN(n) ? null : n
}

function _fmt(m) {
  return {
    ...m,
    pesoAlvo:       m.pesoAlvo       != null ? Number(m.pesoAlvo)       : null,
    gorduraAlvo:    m.gorduraAlvo    != null ? Number(m.gorduraAlvo)    : null,
    massaMagraAlvo: m.massaMagraAlvo != null ? Number(m.massaMagraAlvo) : null
  }
}

async function getAtiva() {
  const m = await prisma.metaSaude.findFirst({ where: { ativa: true }, orderBy: { criadoEm: 'desc' } })
  return m ? _fmt(m) : null
}

async function listar() {
  const items = await prisma.metaSaude.findMany({ orderBy: { criadoEm: 'desc' } })
  return items.map(_fmt)
}

async function criar({ descricao, pesoAlvo, gorduraAlvo, massaMagraAlvo, caloriasAlvo, dataInicio, dataAlvo }) {
  if (!dataInicio) throw new ValidationError('Data de início obrigatória.')
  const dataInicioObj = new Date(dataInicio)
  if (isNaN(dataInicioObj.getTime())) throw new ValidationError('Data de início inválida.')

  const dataAlvoObj = dataAlvo ? new Date(dataAlvo) : null
  if (dataAlvoObj && isNaN(dataAlvoObj.getTime())) throw new ValidationError('Data alvo inválida.')

  const kcal = caloriasAlvo ? parseInt(caloriasAlvo) : null
  if (kcal != null && (isNaN(kcal) || kcal <= 0)) throw new ValidationError('Meta de calorias inválida.')

  // Desativa a meta atual antes de criar
  await prisma.metaSaude.updateMany({ where: { ativa: true }, data: { ativa: false } })

  const m = await prisma.metaSaude.create({
    data: {
      descricao:      descricao      || null,
      pesoAlvo:       _parseDecimal(pesoAlvo),
      gorduraAlvo:    _parseDecimal(gorduraAlvo),
      massaMagraAlvo: _parseDecimal(massaMagraAlvo),
      caloriasAlvo:   kcal,
      dataInicio:     dataInicioObj,
      dataAlvo:       dataAlvoObj,
      ativa:          true
    }
  })
  return _fmt(m)
}

async function atualizar(id, dados) {
  const { descricao, pesoAlvo, gorduraAlvo, massaMagraAlvo, caloriasAlvo, dataAlvo } = dados
  const kcal = caloriasAlvo ? parseInt(caloriasAlvo) : null

  try {
    const m = await prisma.metaSaude.update({
      where: { id },
      data:  {
        descricao:      descricao !== undefined ? (descricao || null) : undefined,
        pesoAlvo:       _parseDecimal(pesoAlvo),
        gorduraAlvo:    _parseDecimal(gorduraAlvo),
        massaMagraAlvo: _parseDecimal(massaMagraAlvo),
        caloriasAlvo:   kcal,
        dataAlvo:       dataAlvo ? new Date(dataAlvo) : null
      }
    })
    return _fmt(m)
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Meta não encontrada.')
    throw e
  }
}

async function remover(id) {
  try {
    await prisma.metaSaude.delete({ where: { id } })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Meta não encontrada.')
    throw e
  }
}

module.exports = { getAtiva, listar, criar, atualizar, remover }
