require('dotenv').config()
const { PrismaClient } = require('@prisma/client')
const { PrismaPg } = require('@prisma/adapter-pg')
const bcrypt = require('bcrypt')

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL })
const prisma = new PrismaClient({ adapter })

const FORMAS_PAGAMENTO = ['Dinheiro', 'Cartão Débito', 'Cartão Crédito', 'PIX', 'Transferência']

const EMAIL_PADRAO = 'augusto.gcp@tutamail.com'

async function main() {
  // Senha nunca hardcoded no código-fonte — sempre vem do ambiente.
  const senhaPlana = process.env.SEED_SENHA
  if (!senhaPlana) {
    throw new Error(
      'Defina SEED_SENHA no ambiente antes de rodar o seed (ex.: SEED_SENHA="..." npx prisma db seed). ' +
      'Nunca hardcode a senha no código-fonte.'
    )
  }

  const senhaHash = await bcrypt.hash(senhaPlana, 12)
  await prisma.usuario.upsert({
    where: { email: EMAIL_PADRAO },
    update: {},
    create: {
      nome: 'Augusto Pires',
      email: EMAIL_PADRAO,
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
  console.log(`Usuário padrão: ${EMAIL_PADRAO} (senha definida via SEED_SENHA — não exibida no log)`)
  console.log(`Formas de pagamento inseridas: ${FORMAS_PAGAMENTO.join(', ')}`)
}

main()
  .catch(e => { console.error(e); process.exit(1) })
  .finally(() => prisma.$disconnect())
