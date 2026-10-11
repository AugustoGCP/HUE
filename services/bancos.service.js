const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError, ConflictError } = require('../lib/errors')

async function listar() {
  return prisma.banco.findMany({
    where:   { deletadoEm: null },
    orderBy: { nome: 'asc' }
  })
}

async function criar(nome) {
  if (!nome) throw new ValidationError('Nome obrigatório.')
  try {
    return await prisma.banco.create({ data: { nome } })
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Já existe um banco com esse nome.')
    throw e
  }
}

async function atualizar(id, nome) {
  if (!nome) throw new ValidationError('Nome obrigatório.')
  try {
    return await prisma.banco.update({
      where: { id, deletadoEm: null },
      data:  { nome }
    })
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Já existe um banco com esse nome.')
    if (e.code === 'P2025') throw new NotFoundError('Banco não encontrado.')
    throw e
  }
}

async function remover(id) {
  try {
    await prisma.banco.update({
      where: { id, deletadoEm: null },
      data:  { deletadoEm: new Date() }
    })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Banco não encontrado.')
    throw e
  }
}

module.exports = { listar, criar, atualizar, remover }
