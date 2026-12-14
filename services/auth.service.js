const bcrypt = require('bcrypt')
const prisma  = require('../lib/prisma')
const { ValidationError } = require('../lib/errors')

const MAX_TENTATIVAS   = 5
const BLOQUEIO_MINUTOS = 15

// Hash dummy constante (custo 12) para igualar o tempo de resposta quando o
// usuário não existe — evita enumeração de e-mails via timing de bcrypt.compare.
const DUMMY_HASH = bcrypt.hashSync('hue-dummy-password', 12)

/**
 * Valida credenciais e retorna o usuário autenticado.
 * Aplica bloqueio após MAX_TENTATIVAS falhas consecutivas.
 * Lança ValidationError para qualquer falha de autenticação.
 */
async function autenticar(email, senha) {
  if (!email || !senha) throw new ValidationError('Preencha todos os campos.')

  const usuario = await prisma.usuario.findUnique({ where: { email } })

  // Mensagem genérica — não revela se o e-mail existe ou não.
  // Executa um bcrypt.compare contra o hash dummy para manter o mesmo custo
  // de tempo do caminho em que o usuário existe (anti-enumeração por timing).
  if (!usuario) {
    await bcrypt.compare(senha, DUMMY_HASH)
    throw new ValidationError('E-mail ou senha inválidos.')
  }

  if (usuario.bloqueadoAte && usuario.bloqueadoAte > new Date()) {
    const restante = Math.ceil((usuario.bloqueadoAte - new Date()) / 60000)
    throw new ValidationError(`Conta bloqueada. Tente novamente em ${restante} minuto(s).`)
  }

  const senhaCorreta = await bcrypt.compare(senha, usuario.senhaHash)

  if (!senhaCorreta) {
    const tentativas   = usuario.tentativasLogin + 1
    const bloqueadoAte = tentativas >= MAX_TENTATIVAS
      ? new Date(Date.now() + BLOQUEIO_MINUTOS * 60 * 1000)
      : null

    await prisma.usuario.update({
      where: { id: usuario.id },
      data:  { tentativasLogin: tentativas, bloqueadoAte }
    })

    // Falha não-bloqueante usa a mesma mensagem genérica do e-mail inexistente,
    // para não revelar a existência da conta nem o nº de tentativas restantes.
    const msg = bloqueadoAte
      ? `Conta bloqueada por ${BLOQUEIO_MINUTOS} minutos após ${MAX_TENTATIVAS} tentativas.`
      : 'E-mail ou senha inválidos.'

    throw new ValidationError(msg)
  }

  await prisma.usuario.update({
    where: { id: usuario.id },
    data:  { tentativasLogin: 0, bloqueadoAte: null, ultimoAcesso: new Date() }
  })

  return usuario
}

module.exports = { autenticar }
