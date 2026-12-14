const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')

const STATUS_VALIDOS = ['PENDENTE', 'PAGO', 'VENCIDO']

const INCLUDE = {
  banco:     { select: { id: true, nome: true } },
  categoria: { select: { id: true, nome: true } }
}

function validarCampos({ descricao, valor, data, bancoId }) {
  if (!descricao || !String(descricao).trim()) throw new ValidationError('Descrição obrigatória.')

  const valorNum = typeof valor === 'number' ? valor : parseFloat(String(valor ?? '').replace(/\./g, '').replace(',', '.'))
  if (isNaN(valorNum) || valorNum <= 0) throw new ValidationError('Valor deve ser maior que zero.')

  if (!data) throw new ValidationError('Data obrigatória.')
  const dataObj = new Date(data)
  if (isNaN(dataObj.getTime())) throw new ValidationError('Data inválida.')

  const bId = parseInt(bancoId)
  if (isNaN(bId)) throw new ValidationError('Banco obrigatório.')

  return { valorNum, dataObj, bancoId: bId }
}

async function listar() {
  return prisma.contaVariavel.findMany({
    where:   { origem: 'MANUAL' },
    orderBy: [{ data: 'desc' }, { id: 'desc' }],
    include:  INCLUDE
  })
}

async function criar({ descricao, valor, data, bancoId, categoriaId }) {
  const { valorNum, dataObj, bancoId: bId } = validarCampos({ descricao, valor, data, bancoId })

  const catId = categoriaId ? (parseInt(categoriaId) || null) : null

  return prisma.contaVariavel.create({
    data: {
      descricao:   String(descricao).trim(),
      valor:       valorNum,
      data:        dataObj,
      origem:      'MANUAL',
      bancoId:     bId,
      categoriaId: catId
    },
    include: INCLUDE
  })
}

async function atualizar(id, { descricao, valor, data, bancoId, categoriaId, status }) {
  const { valorNum, dataObj, bancoId: bId } = validarCampos({ descricao, valor, data, bancoId })

  const catId = categoriaId ? (parseInt(categoriaId) || null) : null

  // Status editável, exceto PAGO — marcar como paga exige dar baixa (gera DEBITO).
  if (status && !STATUS_VALIDOS.includes(status)) throw new ValidationError('Status inválido.')
  if (status === 'PAGO') throw new ValidationError('Para marcar como paga, dê baixa na conta.')

  try {
    return await prisma.contaVariavel.update({
      where: { id },
      data: {
        descricao:   String(descricao).trim(),
        valor:       valorNum,
        data:        dataObj,
        bancoId:     bId,
        categoriaId: catId,
        ...(status ? { status } : {})
      },
      include: INCLUDE
    })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Conta variável não encontrada.')
    throw e
  }
}

async function remover(id) {
  const cv = await prisma.contaVariavel.findUnique({ where: { id } })
  if (!cv) throw new NotFoundError('Conta variável não encontrada.')

  await prisma.$transaction(async (tx) => {
    // Soft-delete das movimentações vinculadas (reverte débito se já paga)
    await tx.movimentacao.updateMany({
      where: { contaVariavelId: id, deletadoEm: null },
      data:  { deletadoEm: new Date() }
    })
    await tx.contaVariavel.delete({ where: { id } })
  })
}

async function darBaixa(id, { formaPagamentoId } = {}) {
  const cv = await prisma.contaVariavel.findUnique({ where: { id } })
  if (!cv) throw new NotFoundError('Conta variável não encontrada.')
  if (cv.status === 'PAGO') throw new ValidationError('Conta variável já está paga.')

  const fpId = formaPagamentoId ? (parseInt(formaPagamentoId) || null) : null

  // Verificar saldo disponível no banco
  const movs = await prisma.movimentacao.findMany({
    where:  { bancoId: cv.bancoId, deletadoEm: null },
    select: { tipo: true, valor: true }
  })
  const saldo = movs.reduce((acc, m) =>
    m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)

  if (saldo < Number(cv.valor)) {
    const saldoFmt = saldo.toFixed(2).replace('.', ',')
    throw new ValidationError(`Saldo insuficiente no banco. Disponível: R$ ${saldoFmt}.`)
  }

  return prisma.$transaction(async (tx) => {
    const atualizada = await tx.contaVariavel.update({
      where: { id },
      data:  { status: 'PAGO', formaPagamentoId: fpId },
      include: INCLUDE
    })
    await tx.movimentacao.create({
      data: {
        bancoId:         cv.bancoId,
        tipo:            'DEBITO',
        valor:           Number(cv.valor),
        descricao:       cv.descricao,
        data:            new Date(),
        contaVariavelId: id
      }
    })
    return atualizada
  })
}

function calcularKpis(contasVariaveis, agora) {
  agora          = agora || new Date()
  const mesAtual = agora.getUTCMonth()
  const anoAtual = agora.getUTCFullYear()

  const thisMes = contasVariaveis.filter(cv => {
    const d = new Date(cv.data)
    return d.getUTCMonth() === mesAtual && d.getUTCFullYear() === anoAtual
  })

  const totalMes    = thisMes.reduce((s, cv) => s + Number(cv.valor), 0)
  const diasNoMes   = new Date(anoAtual, mesAtual + 1, 0).getDate()
  const mediaDiaria = diasNoMes > 0 ? totalMes / diasNoMes : 0

  const catMap = {}
  thisMes.forEach(cv => {
    const nome = cv.categoria ? cv.categoria.nome : 'Sem categoria'
    catMap[nome] = (catMap[nome] || 0) + Number(cv.valor)
  })
  const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1])
  const maiorCat   = catEntries.length > 0 ? catEntries[0][0] : '—'

  return { totalMes, mediaDiaria, lancamentos: thisMes.length, maiorCat, catEntries }
}

module.exports = { listar, criar, atualizar, remover, darBaixa, calcularKpis }
