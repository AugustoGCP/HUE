require('dotenv').config()
const { PrismaClient } = require('@prisma/client')
const { PrismaPg } = require('@prisma/adapter-pg')
const bcrypt = require('bcrypt')

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
const prisma = new PrismaClient({ adapter })

const FORMAS_PAGAMENTO = ['Dinheiro', 'Cartão Débito', 'Cartão Crédito', 'PIX', 'Transferência']

async function main() {
  const senhaHash = await bcrypt.hash('***SENHA-REMOVIDA***', 12)
  await prisma.usuario.upsert({
    where: { email: 'augusto.gcp@tutamail.com' },
    update: {},
    create: {
      nome: 'Augusto Pires',
      email: 'augusto.gcp@tutamail.com',
      senhaHash
    }
  })

  for (const nome of FORMAS_PAGAMENTO) {
    await prisma.formaPagamento.upsert({
      where:  { nome },
      update: {},
      create: { nome }
    })
  }

  console.log('Seed concluído.')
  console.log('Usuário padrão: admin@hue.local / ***SENHA-REMOVIDA***')
  console.log(`Formas de pagamento inseridas: ${FORMAS_PAGAMENTO.join(', ')}`)
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
