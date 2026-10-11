const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')

function _fmt(e) {
  return {
    ...e,
    exercicio: e.exercicio
      ? { ...e.exercicio, caloriasMinuto: e.exercicio.caloriasMinuto != null ? Number(e.exercicio.caloriasMinuto) : null }
      : null
  }
}

async function listarDia(data) {
  const [ano, mes, dia] = data.split('-').map(Number)
  const inicio = new Date(Date.UTC(ano, mes - 1, dia, 0, 0, 0))
  const fim    = new Date(Date.UTC(ano, mes - 1, dia, 23, 59, 59, 999))
  const items  = await prisma.exercicioLog.findMany({
    where:   { data: { gte: inicio, lte: fim } },
    orderBy: [{ data: 'asc' }, { id: 'asc' }],
    include: { exercicio: true }
  })
  return items.map(_fmt)
}

async function criar({ data, exercicioId, descricao, tipo, duracao, calorias, observacao }) {
  if (!data)      throw new ValidationError('Data obrigatória.')
  if (!descricao) throw new ValidationError('Descrição obrigatória.')
  if (!tipo)      throw new ValidationError('Tipo obrigatório.')
  const dur  = parseInt(duracao)
  const kcal = parseInt(calorias)
  if (isNaN(dur)  || dur  <= 0) throw new ValidationError('Duração deve ser maior que zero.')
  if (isNaN(kcal) || kcal <  0) throw new ValidationError('Calorias inválidas.')

  const dataObj  = new Date(data)
  if (isNaN(dataObj.getTime())) throw new ValidationError('Data inválida.')
  const exId = exercicioId ? parseInt(exercicioId) : null

  const e = await prisma.exercicioLog.create({
    data: {
      data:       dataObj,
      exercicioId: exId,
      descricao:  String(descricao).trim(),
      tipo,
      duracao:    dur,
      calorias:   kcal,
      observacao: observacao || null
    },
    include: { exercicio: true }
  })
  return _fmt(e)
}

async function remover(id) {
  try {
    await prisma.exercicioLog.delete({ where: { id } })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Registro não encontrado.')
    throw e
  }
}

function calcGastoDia(logs) {
  return logs.reduce((s, e) => s + e.calorias, 0)
}

module.exports = { listarDia, criar, remover, calcGastoDia }
