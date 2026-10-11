const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError, ConflictError } = require('../lib/errors')

function _fmt(e) {
  return { ...e, caloriasMinuto: e.caloriasMinuto != null ? Number(e.caloriasMinuto) : null }
}

async function listar() {
  const items = await prisma.catalogoExercicio.findMany({ orderBy: { nome: 'asc' } })
  return items.map(_fmt)
}

async function criar({ nome, tipo, caloriasMinuto }) {
  if (!nome || !String(nome).trim()) throw new ValidationError('Nome obrigatório.')
  if (!tipo) throw new ValidationError('Tipo obrigatório.')
  const kcal = caloriasMinuto != null && String(caloriasMinuto).trim() !== ''
    ? parseFloat(String(caloriasMinuto).replace(',', '.'))
    : null
  if (kcal != null && (isNaN(kcal) || kcal < 0)) throw new ValidationError('Calorias/min inválido.')
  try {
    const e = await prisma.catalogoExercicio.create({
      data: { nome: String(nome).trim(), tipo, caloriasMinuto: kcal }
    })
    return _fmt(e)
  } catch (err) {
    if (err.code === 'P2002') throw new ConflictError('Já existe um exercício com esse nome.')
    throw err
  }
}

async function atualizar(id, { nome, tipo, caloriasMinuto }) {
  if (!nome || !String(nome).trim()) throw new ValidationError('Nome obrigatório.')
  const kcal = caloriasMinuto != null && String(caloriasMinuto).trim() !== ''
    ? parseFloat(String(caloriasMinuto).replace(',', '.'))
    : null
  if (kcal != null && (isNaN(kcal) || kcal < 0)) throw new ValidationError('Calorias/min inválido.')
  try {
    const e = await prisma.catalogoExercicio.update({
      where: { id },
      data:  { nome: String(nome).trim(), tipo: tipo || undefined, caloriasMinuto: kcal }
    })
    return _fmt(e)
  } catch (err) {
    if (err.code === 'P2002') throw new ConflictError('Já existe um exercício com esse nome.')
    if (err.code === 'P2025') throw new NotFoundError('Exercício não encontrado.')
    throw err
  }
}

async function remover(id) {
  try {
    await prisma.catalogoExercicio.delete({ where: { id } })
  } catch (err) {
    if (err.code === 'P2025') throw new NotFoundError('Exercício não encontrado.')
    if (err.code === 'P2003') throw new ConflictError('Exercício está em uso e não pode ser excluído.')
    throw err
  }
}

module.exports = { listar, criar, atualizar, remover }
