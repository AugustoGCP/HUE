/**
 * Testes unitários — AuthService.autenticar(email, senha)
 * Prisma e bcrypt completamente mockados; sem conexão com banco.
 *
 * Contrato de segurança verificado:
 *  - Resposta indistinguível entre "e-mail não existe" e "senha errada"
 *    (mesma mensagem exata) — não permite enumeração de usuários.
 *  - bcrypt.compare é executado mesmo quando o e-mail não existe
 *    (mitigação de timing — comparação contra hash dummy).
 */

const mockPrisma = {
  usuario: {
    findUnique: jest.fn(),
    update:     jest.fn(),
  }
}
jest.mock('../../../lib/prisma', () => mockPrisma)

jest.mock('bcrypt', () => ({
  compare:  jest.fn(),
  hashSync: jest.fn(() => '$2b$10$dummyhashdummyhashdummyhashdummyhashdummyhash'),
}))

const bcrypt                = require('bcrypt')
const { autenticar }        = require('../../../services/auth.service')
const { ValidationError }   = require('../../../lib/errors')

const MSG_CREDENCIAIS = 'E-mail ou senha inválidos.'
const MSG_CAMPOS      = 'Preencha todos os campos.'

// ─── Fixtures ───────────────────────────────────────────────────────────────

function makeUsuario(overrides = {}) {
  return {
    id:              1,
    nome:            'Augusto',
    email:           'augusto@example.com',
    senhaHash:       '$2b$10$hashrealdousuariohashrealdousuariohashrealdousuario',
    tentativasLogin: 0,
    bloqueadoAte:    null,
    ...overrides,
  }
}

// Captura o erro lançado por uma promise rejeitada
async function capturarErro(promise) {
  try {
    await promise
    return null
  } catch (err) {
    return err
  }
}

beforeEach(() => {
  jest.clearAllMocks()
  // padrão seguro: update não faz nada relevante nos testes
  mockPrisma.usuario.update.mockResolvedValue(makeUsuario())
})

// ─── 1 e 2 — campos obrigatórios ──────────────────────────────────────────────

describe('campos obrigatórios', () => {
  test('email vazio → ValidationError "Preencha todos os campos."', async () => {
    await expect(autenticar('', 'senha123')).rejects.toThrow(ValidationError)
    await expect(autenticar('', 'senha123')).rejects.toThrow(MSG_CAMPOS)
  })

  test('senha vazia → ValidationError "Preencha todos os campos."', async () => {
    await expect(autenticar('augusto@example.com', '')).rejects.toThrow(ValidationError)
    await expect(autenticar('augusto@example.com', '')).rejects.toThrow(MSG_CAMPOS)
  })
})

// ─── 3 — e-mail inexistente (sem enumeração + mitigação de timing) ────────────

describe('e-mail não cadastrado', () => {
  test('findUnique → null: rejeita com mensagem genérica E executa bcrypt.compare', async () => {
    mockPrisma.usuario.findUnique.mockResolvedValue(null)
    bcrypt.compare.mockResolvedValue(false)

    const err = await capturarErro(autenticar('naoexiste@example.com', 'senha123'))

    expect(err).toBeInstanceOf(ValidationError)
    expect(err.message).toBe(MSG_CREDENCIAIS)
    // bcrypt deve rodar mesmo sem usuário (comparação contra hash dummy)
    expect(bcrypt.compare).toHaveBeenCalled()
  })
})

// ─── 4 — senha incorreta ──────────────────────────────────────────────────────

describe('senha incorreta', () => {
  test('usuário existe + bcrypt.compare false: rejeita com mensagem genérica', async () => {
    mockPrisma.usuario.findUnique.mockResolvedValue(makeUsuario())
    bcrypt.compare.mockResolvedValue(false)

    const err = await capturarErro(autenticar('augusto@example.com', 'errada'))

    expect(err).toBeInstanceOf(ValidationError)
    expect(err.message).toBe(MSG_CREDENCIAIS)
    // não pode vazar contagem de tentativas restantes
    expect(err.message).not.toMatch(/tentativ/i)
    expect(err.message).not.toMatch(/\d/)
  })
})

// ─── 5 — mensagens indistinguíveis (anti-enumeração) ──────────────────────────

describe('anti-enumeração: mensagens idênticas', () => {
  test('mensagem de e-mail inexistente === mensagem de senha errada', async () => {
    // Caso 3: e-mail inexistente
    mockPrisma.usuario.findUnique.mockResolvedValue(null)
    bcrypt.compare.mockResolvedValue(false)
    const errEmail = await capturarErro(autenticar('naoexiste@example.com', 'x'))

    jest.clearAllMocks()
    mockPrisma.usuario.update.mockResolvedValue(makeUsuario())

    // Caso 4: senha errada
    mockPrisma.usuario.findUnique.mockResolvedValue(makeUsuario())
    bcrypt.compare.mockResolvedValue(false)
    const errSenha = await capturarErro(autenticar('augusto@example.com', 'errada'))

    expect(errEmail.message).toBe(errSenha.message)
    expect(errEmail.message).toBe(MSG_CREDENCIAIS)
  })
})

// ─── 6 — autenticação bem-sucedida ────────────────────────────────────────────

describe('senha correta', () => {
  test('usuário existe + bcrypt.compare true: resolve e retorna o usuário', async () => {
    const usuario = makeUsuario()
    mockPrisma.usuario.findUnique.mockResolvedValue(usuario)
    bcrypt.compare.mockResolvedValue(true)

    const result = await autenticar('augusto@example.com', 'senhaCorreta')

    expect(result).toBeTruthy()
    expect(result.id).toBe(usuario.id)
    expect(result.email).toBe(usuario.email)
  })
})

// ─── 7 — conta bloqueada ──────────────────────────────────────────────────────

describe('conta bloqueada', () => {
  test('bloqueadoAte no futuro: rejeita com mensagem contendo "bloquead"', async () => {
    const futuro = new Date(Date.now() + 15 * 60 * 1000) // +15min
    mockPrisma.usuario.findUnique.mockResolvedValue(makeUsuario({ bloqueadoAte: futuro }))
    bcrypt.compare.mockResolvedValue(true)

    const err = await capturarErro(autenticar('augusto@example.com', 'senhaCorreta'))

    expect(err).toBeInstanceOf(ValidationError)
    expect(err.message).toMatch(/bloquead/i)
  })
})
