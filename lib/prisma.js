// dotenv NÃO é carregado aqui — deve ser carregado pelo entry point (app.js / seed.js).
// Carregar dotenv dentro de um módulo de biblioteca causa problemas de ordem de inicialização.
const { PrismaClient } = require('@prisma/client')
const { PrismaPg }     = require('@prisma/adapter-pg')

function createPrisma() {
  const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
  return new PrismaClient({ adapter })
}

// Cache global apenas em desenvolvimento — nunca em produção ou testes.
const globalForPrisma = globalThis
const prisma =
  process.env.NODE_ENV === 'development'
    ? (globalForPrisma.prisma ?? (globalForPrisma.prisma = createPrisma()))
    : createPrisma()

module.exports = prisma
