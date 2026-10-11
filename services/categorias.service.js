const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError, ConflictError } = require('../lib/errors')

async function listar() {
  return prisma.categoria.findMany({ orderBy: { nome: 'asc' } })
}

async function criar(nome) {
  if (!nome) throw new ValidationError('Nome obrigatório.')
  try {
    return await prisma.categoria.create({ data: { nome } })
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Já existe uma categoria com esse nome.')
    throw e
  }
}

async function atualizar(id, nome) {
  if (!nome) throw new ValidationError('Nome obrigatório.')
  try {
    return await prisma.categoria.update({ where: { id }, data: { nome } })
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Já existe uma categoria com esse nome.')
    if (e.code === 'P2025') throw new NotFoundError('Categoria não encontrada.')
    throw e
  }
}

async function remover(id) {
  try {
    await prisma.categoria.delete({ where: { id } })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Categoria não encontrada.')
    if (e.code === 'P2003') throw new ConflictError('Categoria está em uso e não pode ser excluída.')
    throw e
  }
}

module.exports = { listar, criar, atualizar, remover }
