/**
 * Harness — Prisma client para testes de integração
 *
 * Use dentro do jest.mock de cada arquivo de integração:
 *
 *   jest.mock('../../../lib/prisma', () => require('../../harness/prisma').createTestPrisma())
 *
 * Garante que DATABASE_URL_TEST existe e aponta para um banco que contém "test"
 * no nome — proteção explícita contra tocar no banco de produção.
 */

function createTestPrisma() {
  const testUrl = process.env.DATABASE_URL_TEST
  if (!testUrl)
    throw new Error('[harness] DATABASE_URL_TEST não definida — abortando para não tocar no banco de produção.')
  if (!testUrl.toLowerCase().includes('test'))
    throw new Error(`[harness] DATABASE_URL_TEST suspeita (não contém "test"): ${testUrl}`)

  const { PrismaClient } = require('@prisma/client')
  const { PrismaPg }     = require('@prisma/adapter-pg')
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: testUrl }) })
}

module.exports = { createTestPrisma }
