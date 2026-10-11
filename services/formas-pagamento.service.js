const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError, ConflictError } = require('../lib/errors')

async function listar() {
  return prisma.formaPagamento.findMany({ orderBy: { nome: 'asc' } })
}

async function criar(nome) {
  if (!nome || !String(nome).trim()) throw new ValidationError('Nome obrigatório.')
  try {
    return await prisma.formaPagamento.create({ data: { nome: String(nome).trim() } })
  } catch (e) {
    if (e.code === 'P2002') throw new ConflictError('Já existe uma forma de pagamento com esse nome.')
    throw e
  }
}

async function atualizar(id, nome) {
  if (!nome || !String(nome).trim()) throw new ValidationError('Nome obrigatório.')
  try {
    return await prisma.formaPagamento.update({
      where: { id },
      data:  { nome: String(nome).trim() }
    })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Forma de pagamento não encontrada.')
    if (e.code === 'P2002') throw new ConflictError('Já existe uma forma de pagamento com esse nome.')
    throw e
  }
}

async function remover(id) {
  try {
    await prisma.formaPagamento.delete({ where: { id } })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Forma de pagamento não encontrada.')
    if (e.code === 'P2003') throw new ConflictError('Forma de pagamento está em uso e não pode ser excluída.')
    throw e
  }
}

module.exports = { listar, criar, atualizar, remover }
