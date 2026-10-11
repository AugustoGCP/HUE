const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')

const INCLUDE = { produto: { select: { id: true, nome: true } } }

function _status(qtdAtual, qtdMinima) {
  const atual = Number(qtdAtual)
  if (atual <= 0) return 'ESGOTADO'
  if (qtdMinima !== null && qtdMinima !== undefined && atual < Number(qtdMinima)) return 'BAIXO'
  return 'OK'
}

function _fmt(item) {
  return {
    ...item,
    qtdAtual:  Number(item.qtdAtual),
    qtdMinima: item.qtdMinima !== null ? Number(item.qtdMinima) : null,
    status:    _status(item.qtdAtual, item.qtdMinima)
  }
}

function _parseQtd(val, campo) {
  const n = parseFloat(String(val ?? '').replace(',', '.'))
  if (isNaN(n)) throw new ValidationError(`${campo} inválida.`)
  return n
}

// ─── Listar ───────────────────────────────────────────────────────────────────

async function listar() {
  const items = await prisma.despenca.findMany({
    orderBy: { produto: { nome: 'asc' } },
    include: INCLUDE
  })
  return items.map(_fmt)
}

// ─── Adicionar / somar ────────────────────────────────────────────────────────
// Se já existe um item para o produto, soma qtdAtual; senão cria novo.

async function adicionar({ produtoId, qtd, unidade }) {
  const pId = parseInt(produtoId)
  if (isNaN(pId)) throw new ValidationError('Produto obrigatório.')

  const qtdNum = _parseQtd(qtd, 'Quantidade')
  if (qtdNum <= 0) throw new ValidationError('Quantidade deve ser maior que zero.')

  const produto = await prisma.produto.findUnique({ where: { id: pId } })
  if (!produto) throw new NotFoundError('Produto não encontrado.')

  const unidadeVal = (unidade && String(unidade).trim()) || produto.unidade || null

  const existing = await prisma.despenca.findFirst({ where: { produtoId: pId } })

  if (existing) {
    const item = await prisma.despenca.update({
      where: { id: existing.id },
      data:  { qtdAtual: Number(existing.qtdAtual) + qtdNum, unidade: unidadeVal },
      include: INCLUDE
    })
    return _fmt(item)
  }

  const item = await prisma.despenca.create({
    data:    { produtoId: pId, qtdAtual: qtdNum, unidade: unidadeVal },
    include: INCLUDE
  })
  return _fmt(item)
}

// ─── Subtrair ─────────────────────────────────────────────────────────────────
// Nunca vai abaixo de zero.

async function subtrair(id, qtd) {
  const qtdNum = _parseQtd(qtd, 'Quantidade')
  if (qtdNum <= 0) throw new ValidationError('Quantidade deve ser maior que zero.')

  const existing = await prisma.despenca.findUnique({ where: { id } })
  if (!existing) throw new NotFoundError('Item não encontrado na despença.')

  const novaQtd = Math.max(0, Number(existing.qtdAtual) - qtdNum)

  const item = await prisma.despenca.update({
    where:   { id },
    data:    { qtdAtual: novaQtd },
    include: INCLUDE
  })
  return _fmt(item)
}

// ─── Atualizar ────────────────────────────────────────────────────────────────

async function atualizar(id, { qtdAtual, qtdMinima, unidade }) {
  const qtdNum = _parseQtd(qtdAtual, 'Quantidade atual')
  if (qtdNum < 0) throw new ValidationError('Quantidade atual deve ser maior ou igual a zero.')

  let qtdMinNum = null
  if (qtdMinima !== undefined && qtdMinima !== null && String(qtdMinima).trim() !== '') {
    qtdMinNum = _parseQtd(qtdMinima, 'Qtd. mínima')
    if (qtdMinNum < 0) throw new ValidationError('Qtd. mínima deve ser maior ou igual a zero.')
  }

  try {
    const item = await prisma.despenca.update({
      where:   { id },
      data:    { qtdAtual: qtdNum, qtdMinima: qtdMinNum, unidade: (unidade && String(unidade).trim()) || null },
      include: INCLUDE
    })
    return _fmt(item)
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Item não encontrado na despença.')
    throw e
  }
}

// ─── Remover ──────────────────────────────────────────────────────────────────

async function remover(id) {
  try {
    await prisma.despenca.delete({ where: { id } })
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Item não encontrado na despença.')
    throw e
  }
}

module.exports = { listar, adicionar, subtrair, atualizar, remover }
