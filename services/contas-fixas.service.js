const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')
const { calcularFatura } = require('./cartoes.service')

const RECORRENCIAS   = ['MENSAL', 'SEMANAL', 'UNICA']
const STATUS_VALIDOS = ['PENDENTE', 'PAGO', 'VENCIDO']

const INCLUDE = {
  banco:     { select: { id: true, nome: true } },
  categoria: { select: { id: true, nome: true } }
}

function getMesAtual() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function validarCampos({ descricao, valor, vencimento, recorrencia }) {
  if (!descricao || !String(descricao).trim()) throw new ValidationError('Descrição obrigatória.')

  const valorNum = typeof valor === 'number' ? valor : parseFloat(String(valor ?? '').replace(/\./g, '').replace(',', '.'))
  if (isNaN(valorNum) || valorNum <= 0) throw new ValidationError('Valor deve ser maior que zero.')

  const vencNum = parseInt(vencimento)
  if (isNaN(vencNum) || vencNum < 1 || vencNum > 31) throw new ValidationError('Vencimento deve ser entre 1 e 31.')

  if (!RECORRENCIAS.includes(recorrencia)) throw new ValidationError('Recorrência inválida.')

  return { valorNum, vencNum }
}

async function listar(mes) {
  const where = mes ? { mesReferencia: mes } : {}
  return prisma.contaFixa.findMany({
    where,
    orderBy: [{ vencimento: 'desc' }, { id: 'desc' }],
    include:  INCLUDE
  })
}

/**
 * Gera instâncias de contas MENSAL para o mês informado.
 * Busca a instância mais recente de cada conta MENSAL anterior ao mês alvo
 * e cria uma cópia PENDENTE se ainda não existir para o mês.
 */
async function gerarInstanciasMes(mes) {
  if (!mes) return

  // Contas MENSAL que já existem no mês alvo
  const existentes = await prisma.contaFixa.findMany({
    where: { mesReferencia: mes, recorrencia: 'MENSAL' }
  })
  const descExistentes = new Set(existentes.map(e => e.descricao))

  // Todas as contas MENSAL de meses anteriores, ordenadas do mais recente
  const anteriores = await prisma.contaFixa.findMany({
    where: { recorrencia: 'MENSAL', mesReferencia: { lt: mes } },
    orderBy: { mesReferencia: 'desc' }
  })

  // Pega a mais recente de cada descrição (template mais atualizado)
  const maisRecentePorDesc = {}
  for (const cf of anteriores) {
    if (!maisRecentePorDesc[cf.descricao]) {
      maisRecentePorDesc[cf.descricao] = cf
    }
  }

  // Cria instâncias faltantes
  const criadas = []
  for (const cf of Object.values(maisRecentePorDesc)) {
    if (!descExistentes.has(cf.descricao)) {
      // Fatura de cartão: recalcula valor pelos lançamentos do mês alvo
      let valorNovo = Number(cf.valor)
      if (cf.cartaoId) {
        const lancamentos = await prisma.lancamentoCartao.findMany({
          where: { cartaoId: cf.cartaoId, deletadoEm: null }
        })
        valorNovo = calcularFatura(lancamentos, mes)
      }

      const nova = await prisma.contaFixa.create({
        data: {
          descricao:     cf.descricao,
          valor:         valorNovo,
          vencimento:    cf.vencimento,
          recorrencia:   'MENSAL',
          categoriaId:   cf.categoriaId,
          bancoId:       cf.bancoId,
          cartaoId:      cf.cartaoId ?? null,
          mesReferencia: mes
        },
        include: INCLUDE
      })
      criadas.push(nova)
    }
  }

  return criadas
}

async function criar({ descricao, valor, vencimento, recorrencia, categoriaId, mesReferencia }) {
  const { valorNum, vencNum } = validarCampos({ descricao, valor, vencimento, recorrencia })

  const catId = categoriaId ? (parseInt(categoriaId) || null) : null
  const mes   = mesReferencia || getMesAtual()

  return prisma.contaFixa.create({
    data: {
      descricao:     String(descricao).trim(),
      valor:         valorNum,
      vencimento:    vencNum,
      recorrencia,
      categoriaId:   catId,
      mesReferencia: mes
    },
    include: INCLUDE
  })
}

async function atualizar(id, { descricao, valor, vencimento, recorrencia, categoriaId, status }) {
  const { valorNum, vencNum } = validarCampos({ descricao, valor, vencimento, recorrencia })

  const catId = categoriaId ? (parseInt(categoriaId) || null) : null

  // Status pode ser editado manualmente (ex.: VENCIDO), mas PAGO nunca —
  // marcar como paga exige dar baixa (que gera o DEBITO e checa saldo).
  if (status && !STATUS_VALIDOS.includes(status)) throw new ValidationError('Status inválido.')
  if (status === 'PAGO') throw new ValidationError('Para marcar como paga, dê baixa na conta.')

  try {
    return await prisma.contaFixa.update({
      where: { id },
      data: {
        descricao:   String(descricao).trim(),
        valor:       valorNum,
        vencimento:  vencNum,
        recorrencia,
        categoriaId: catId,
        ...(status ? { status } : {})
      },
      include: INCLUDE
    })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Conta fixa não encontrada.')
    throw e
  }
}

async function darBaixa(id, { bancoId, formaPagamentoId }) {
  const cf = await prisma.contaFixa.findUnique({ where: { id } })
  if (!cf) throw new NotFoundError('Conta fixa não encontrada.')
  if (cf.status === 'PAGO') throw new ValidationError('Conta fixa já está paga.')
  if (Number(cf.valor) <= 0) throw new ValidationError('Não é possível dar baixa em conta com valor zero.')

  const bId = parseInt(bancoId)
  if (isNaN(bId)) throw new ValidationError('Banco obrigatório.')

  const fpId = formaPagamentoId ? (parseInt(formaPagamentoId) || null) : null

  // Verificar saldo disponível no banco
  const movs = await prisma.movimentacao.findMany({
    where:  { bancoId: bId, deletadoEm: null },
    select: { tipo: true, valor: true }
  })
  const saldo = movs.reduce((acc, m) =>
    m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)

  if (saldo < Number(cf.valor)) {
    const saldoFmt = saldo.toFixed(2).replace('.', ',')
    throw new ValidationError(`Saldo insuficiente no banco. Disponível: R$ ${saldoFmt}.`)
  }

  return prisma.$transaction(async (tx) => {
    const atualizada = await tx.contaFixa.update({
      where: { id },
      data:  { status: 'PAGO', bancoId: bId, formaPagamentoId: fpId },
      include: INCLUDE
    })
    await tx.movimentacao.create({
      data: {
        bancoId:     bId,
        tipo:        'DEBITO',
        valor:       Number(cf.valor),
        descricao:   cf.descricao,
        data:        new Date(),
        contaFixaId: id
      }
    })
    return atualizada
  })
}

async function remover(id) {
  const cf = await prisma.contaFixa.findUnique({ where: { id } })
  if (!cf) throw new NotFoundError('Conta fixa não encontrada.')

  await prisma.$transaction(async (tx) => {
    await tx.movimentacao.updateMany({
      where: { contaFixaId: id, deletadoEm: null },
      data:  { deletadoEm: new Date() }
    })
    await tx.contaFixa.delete({ where: { id } })
  })
}

function calcularKpis(contasFixas) {
  const totalGeral    = contasFixas.reduce((s, cf) => s + Number(cf.valor), 0)
  const totalPago     = contasFixas.filter(cf => cf.status === 'PAGO').reduce((s, cf) => s + Number(cf.valor), 0)
  const totalPendente = contasFixas.filter(cf => cf.status === 'PENDENTE').reduce((s, cf) => s + Number(cf.valor), 0)
  const totalVencido  = contasFixas.filter(cf => cf.status === 'VENCIDO').reduce((s, cf) => s + Number(cf.valor), 0)

  const porCategoria = {}
  contasFixas.forEach(cf => {
    const nome = cf.categoria ? cf.categoria.nome : 'Sem categoria'
    porCategoria[nome] = (porCategoria[nome] || 0) + Number(cf.valor)
  })
  const catEntries = Object.entries(porCategoria).sort((a, b) => b[1] - a[1])

  return { totalGeral, totalPago, totalPendente, totalVencido, catEntries }
}

module.exports = { listar, criar, atualizar, darBaixa, remover, gerarInstanciasMes, getMesAtual, calcularKpis }
