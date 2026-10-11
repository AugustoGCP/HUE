const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError, ConflictError } = require('../lib/errors')

async function listar() {
  return prisma.mercado.findMany({ orderBy: { nome: 'asc' } })
}

async function criar(nome) {
  if (!nome) throw new ValidationError('Nome obrigatório.')
  try {
    return await prisma.mercado.create({ data: { nome } })
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Já existe um mercado com esse nome.')
    throw e
  }
}

async function atualizar(id, nome) {
  if (!nome) throw new ValidationError('Nome obrigatório.')
  try {
    return await prisma.mercado.update({ where: { id }, data: { nome } })
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Já existe um mercado com esse nome.')
    if (e.code === 'P2025') throw new NotFoundError('Mercado não encontrado.')
    throw e
  }
}

async function remover(id) {
  try {
    await prisma.mercado.delete({ where: { id } })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Mercado não encontrado.')
    if (e.code === 'P2003') throw new ConflictError('Mercado está em uso e não pode ser excluído.')
    throw e
  }
}

module.exports = { listar, criar, atualizar, remover }
