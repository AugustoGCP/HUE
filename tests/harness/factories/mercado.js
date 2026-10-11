/**
 * Factory — Mercado
 */

const prisma = require('../../../lib/prisma')

async function criarMercado(overrides = {}) {
  return prisma.mercado.create({
    data: { nome: `Mercado Test ${Date.now()}`, ...overrides }
  })
}

async function limparMercado(mercadoId) {
  await prisma.mercado.delete({ where: { id: mercadoId } }).catch(() => {})
}

module.exports = { criarMercado, limparMercado }
