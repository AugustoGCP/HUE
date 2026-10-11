const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError, ConflictError } = require('../lib/errors')

async function listar() {
  return prisma.produto.findMany({ orderBy: { nome: 'asc' } })
}

async function criar(nome, unidade) {
  if (!nome) throw new ValidationError('Nome obrigatório.')
  try {
    return await prisma.produto.create({ data: { nome, unidade: unidade || null } })
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Já existe um produto com esse nome.')
    throw e
  }
}

async function atualizar(id, nome, unidade) {
  if (!nome) throw new ValidationError('Nome obrigatório.')
  try {
    return await prisma.produto.update({ where: { id }, data: { nome, unidade: unidade || null } })
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Já existe um produto com esse nome.')
    if (e.code === 'P2025') throw new NotFoundError('Produto não encontrado.')
    throw e
  }
}

async function remover(id) {
  try {
    await prisma.produto.delete({ where: { id } })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Produto não encontrado.')
    if (e.code === 'P2003') throw new ConflictError('Produto está em uso e não pode ser excluído.')
    throw e
  }
}

module.exports = { listar, criar, atualizar, remover }
