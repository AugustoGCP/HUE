const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')

const RECORRENCIAS_VALIDAS = ['MENSAL', 'SEMANAL', 'UNICA']

function validar({ descricao, valor, recorrencia, diaReceb, bancoId }) {
  if (!descricao)                                            throw new ValidationError('Descrição obrigatória.')
  if (isNaN(valor) || valor <= 0)                           throw new ValidationError('Valor inválido.')
  if (!RECORRENCIAS_VALIDAS.includes(recorrencia))          throw new ValidationError('Recorrência inválida.')
  if (isNaN(diaReceb) || diaReceb < 1 || diaReceb > 31)    throw new ValidationError('Dia inválido.')
  if (isNaN(bancoId))                                       throw new ValidationError('Banco obrigatório.')
}

async function listar() {
  return prisma.receita.findMany({
    where:   { ativa: true },
    orderBy: { descricao: 'asc' },
    include: { banco: { select: { nome: true } } }
  })
}

async function criar(dados) {
  validar(dados)
  return prisma.receita.create({
    data:    dados,
    include: { banco: { select: { nome: true } } }
  })
}

async function atualizar(id, dados) {
  validar(dados)
  try {
    return await prisma.receita.update({
      where:   { id, ativa: true },
      data:    dados,
      include: { banco: { select: { nome: true } } }
    })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Receita não encontrada.')
    throw e
  }
}

async function desativar(id) {
  try {
    await prisma.receita.update({
      where: { id, ativa: true },
      data:  { ativa: false }
    })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Receita não encontrada.')
    throw e
  }
}

module.exports = { listar, criar, atualizar, desativar }
