/**
 * Factory — Categoria
 */

const prisma = require('../../../lib/prisma')

async function criarCategoria(overrides = {}) {
  return prisma.categoria.create({
    data: { nome: `Categoria Test ${Date.now()}`, ...overrides }
  })
}

async function limparCategoria(categoriaId) {
  await prisma.categoria.delete({ where: { id: categoriaId } }).catch(() => {})
}

module.exports = { criarCategoria, limparCategoria }
