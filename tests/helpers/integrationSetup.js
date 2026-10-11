// Executado pelo Jest antes de cada arquivo de integração (setupFiles).
// Garante isolamento total do banco de dados de teste.

require('dotenv').config()

const testUrl = process.env.DATABASE_URL_TEST

if (!testUrl) {
  throw new Error(
    '\n[Testes de integração] DATABASE_URL_TEST não está definida.\n' +
    'Adicione ao .env:\n' +
    '  DATABASE_URL_TEST="postgresql://usuario:senha@localhost:5432/hue_test?schema=public"\n'
  )
}

// Sobrescreve DATABASE_URL para qualquer módulo que a leia diretamente.
process.env.DATABASE_URL = testUrl

// Sinaliza explicitamente que estamos em modo de teste.
process.env.NODE_ENV = 'test'
