/**
 * Factory — Banco
 *
 * criarBanco(overrides?)         → cria banco com nome único
 * criarBancoComSaldo(valor?, overrides?) → cria banco + crédito inicial
 * limparBanco(bancoId)           → remove movimentações + banco
 *
 * Nome padrão inclui Date.now() para garantir unicidade entre execuções paralelas.
 */

const prisma = require('../../../lib/prisma')

async function criarBanco(overrides = {}) {
  return prisma.banco.create({
    data: { nome: `Banco Test ${Date.now()}`, ...overrides }
  })
}

async function criarBancoComSaldo(saldoInicial = 10000, overrides = {}) {
  const banco = await criarBanco(overrides)
  await prisma.movimentacao.create({
    data: {
      bancoId:   banco.id,
      tipo:      'CREDITO',
      valor:     saldoInicial,
      descricao: 'Saldo inicial teste',
      data:      new Date()
    }
  })
  return banco
}

async function limparBanco(bancoId) {
  await prisma.movimentacao.deleteMany({ where: { bancoId } })
  await prisma.banco.delete({ where: { id: bancoId } }).catch(() => {})
}

module.exports = { criarBanco, criarBancoComSaldo, limparBanco }
