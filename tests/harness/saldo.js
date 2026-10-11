/**
 * Harness — Cálculo de saldo bancário
 *
 * saldoBanco(bancoId) recalcula o saldo de um banco somando movimentações
 * não deletadas — replica a lógica do service para asserções nos testes.
 *
 * Usa lib/prisma diretamente; em contexto de teste, lib/prisma é mockado para
 * apontar ao banco de teste (via jest.mock + createTestPrisma no arquivo raiz).
 */

const prisma = require('../../lib/prisma')

async function saldoBanco(bancoId) {
  const movs = await prisma.movimentacao.findMany({
    where: { bancoId, deletadoEm: null }
  })
  return movs.reduce(
    (acc, m) => m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor),
    0
  )
}

module.exports = { saldoBanco }
