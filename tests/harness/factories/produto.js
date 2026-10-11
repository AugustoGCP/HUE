/**
 * Factory — Produto
 */

const prisma = require('../../../lib/prisma')

async function criarProduto(overrides = {}) {
  return prisma.produto.create({
    data: { nome: `Produto Test ${Date.now()}`, ...overrides }
  })
}

async function limparProduto(produtoId) {
  await prisma.despenca.deleteMany({ where: { produtoId } }).catch(() => {})
  await prisma.produto.delete({ where: { id: produtoId } }).catch(() => {})
}

module.exports = { criarProduto, limparProduto }
