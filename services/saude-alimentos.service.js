const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError, ConflictError } = require('../lib/errors')

const CAMPOS_NUTRIENTES = [
  'calorias', 'proteina', 'carboidrato', 'gordura',
  'acucar', 'gorduraSat', 'gorduraTrans', 'fibra',
  'sodio', 'calcio', 'ferro', 'potassio', 'magnesio', 'zinco',
  'vitaminaA', 'vitaminaC', 'vitaminaD', 'vitaminaE',
  'vitaminaB6', 'vitaminaB12', 'folato'
]

const OBRIGATORIOS = ['calorias', 'proteina', 'carboidrato', 'gordura']

function _parseNutrientes(dados) {
  const result = {}
  for (const campo of CAMPOS_NUTRIENTES) {
    const val = dados[campo]
    if (val === undefined || val === null || String(val).trim() === '') {
      result[campo] = null
    } else {
      const n = parseFloat(String(val).replace(',', '.'))
      if (isNaN(n) || n < 0) throw new ValidationError(`${campo}: valor inválido.`)
      result[campo] = n
    }
  }
  return result
}

function _fmt(a) {
  const out = { ...a }
  for (const campo of CAMPOS_NUTRIENTES) {
    out[campo] = a[campo] != null ? Number(a[campo]) : null
  }
  return out
}

async function listar() {
  const items = await prisma.alimento.findMany({ orderBy: { nome: 'asc' } })
  return items.map(_fmt)
}

async function buscar(termo) {
  const items = await prisma.alimento.findMany({
    where:   { nome: { contains: termo, mode: 'insensitive' } },
    orderBy: { nome: 'asc' }
  })
  return items.map(_fmt)
}

async function criar(dados) {
  if (!dados.nome || !String(dados.nome).trim()) throw new ValidationError('Nome obrigatório.')
  const nutrientes = _parseNutrientes(dados)
  for (const campo of OBRIGATORIOS) {
    if (nutrientes[campo] == null) throw new ValidationError(`${campo} é obrigatório.`)
  }
  try {
    const a = await prisma.alimento.create({
      data: { nome: String(dados.nome).trim(), ...nutrientes }
    })
    return _fmt(a)
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Já existe um alimento com esse nome.')
    throw e
  }
}

async function atualizar(id, dados) {
  if (!dados.nome || !String(dados.nome).trim()) throw new ValidationError('Nome obrigatório.')
  const nutrientes = _parseNutrientes(dados)
  for (const campo of OBRIGATORIOS) {
    if (nutrientes[campo] == null) throw new ValidationError(`${campo} é obrigatório.`)
  }
  try {
    const a = await prisma.alimento.update({
      where: { id },
      data:  { nome: String(dados.nome).trim(), ...nutrientes }
    })
    return _fmt(a)
  } catch (e) {
    if (e.code === 'P2002')  throw new ConflictError('Já existe um alimento com esse nome.')
    if (e.code === 'P2025')  throw new NotFoundError('Alimento não encontrado.')
    throw e
  }
}

async function remover(id) {
  try {
    await prisma.alimento.delete({ where: { id } })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Alimento não encontrado.')
    if (e.code === 'P2003') throw new ConflictError('Alimento está em uso e não pode ser excluído.')
    throw e
  }
}

module.exports = { listar, buscar, criar, atualizar, remover, CAMPOS_NUTRIENTES }
