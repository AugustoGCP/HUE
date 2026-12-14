const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')

const INCLUDE = {
  mercado:        { select: { id: true, nome: true } },
  banco:          { select: { id: true, nome: true } },
  formaPagamento: { select: { id: true, nome: true } },
  itens: {
    orderBy: { id: 'asc' },
    include: { produto: { select: { id: true, nome: true } } }
  }
}

function _fmt(c) {
  return {
    ...c,
    total: Number(c.total),
    itens: c.itens.map(i => ({
      ...i,
      qtd:      Number(i.qtd),
      preco:    Number(i.preco),
      subtotal: Number(i.subtotal)
    }))
  }
}

function _parseItens(itens) {
  if (!Array.isArray(itens) || itens.length === 0)
    throw new ValidationError('A compra deve ter pelo menos um item.')

  return itens.map((item, idx) => {
    const produtoId = parseInt(item.produtoId)
    if (isNaN(produtoId)) throw new ValidationError(`Item ${idx + 1}: produto inválido.`)
    const qtd = parseFloat(String(item.qtd ?? '').replace(',', '.'))
    if (isNaN(qtd) || qtd <= 0) throw new ValidationError(`Item ${idx + 1}: quantidade inválida.`)
    const preco = parseFloat(String(item.preco ?? '').replace(',', '.'))
    if (isNaN(preco) || preco <= 0) throw new ValidationError(`Item ${idx + 1}: preço inválido.`)
    return { produtoId, qtd, preco, subtotal: parseFloat((qtd * preco).toFixed(2)) }
  })
}

// ─── Listar ───────────────────────────────────────────────────────────────────

async function listar() {
  const compras = await prisma.compra.findMany({
    orderBy: { data: 'desc' },
    include:  INCLUDE
  })
  return compras.map(_fmt)
}

// ─── Criar ────────────────────────────────────────────────────────────────────

async function criar({ mercadoId, bancoId, formaPagamento, data, itens }) {
  const mId = parseInt(mercadoId)
  if (isNaN(mId)) throw new ValidationError('Estabelecimento obrigatório.')

  const bId = parseInt(bancoId)
  if (isNaN(bId)) throw new ValidationError('Banco obrigatório.')

  const fpId = formaPagamento ? parseInt(formaPagamento) : null
  if (fpId !== null && isNaN(fpId)) throw new ValidationError('Forma de pagamento inválida.')

  if (!data) throw new ValidationError('Data obrigatória.')
  const dataObj = new Date(data)
  if (isNaN(dataObj.getTime())) throw new ValidationError('Data inválida.')

  const itensValidos = _parseItens(itens)
  const total = parseFloat(itensValidos.reduce((acc, i) => acc + i.subtotal, 0).toFixed(2))

  const [mercado, banco] = await Promise.all([
    prisma.mercado.findUnique({ where: { id: mId } }),
    prisma.banco.findFirst({ where: { id: bId, deletadoEm: null } })
  ])
  if (!mercado) throw new NotFoundError('Estabelecimento não encontrado.')
  if (!banco)   throw new NotFoundError('Banco não encontrado.')

  // Verificar saldo disponível no banco antes de persistir qualquer coisa
  const movs = await prisma.movimentacao.findMany({
    where:  { bancoId: bId, deletadoEm: null },
    select: { tipo: true, valor: true }
  })
  const saldo = movs.reduce((acc, m) =>
    m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)

  if (saldo < total) {
    const saldoFmt = saldo.toFixed(2).replace('.', ',')
    throw new ValidationError(`Saldo insuficiente no banco. Disponível: R$ ${saldoFmt}.`)
  }

  const descricao = `Compra - ${mercado.nome}`

  return prisma.$transaction(async (tx) => {
    const cv = await tx.contaVariavel.create({
      data: {
        descricao,
        valor:   total,
        data:    dataObj,
        origem:  'COMPRA',
        status:  'PAGO',
        bancoId: bId
      }
    })

    await tx.movimentacao.create({
      data: {
        bancoId:         bId,
        tipo:            'DEBITO',
        valor:           total,
        descricao,
        data:            dataObj,
        contaVariavelId: cv.id
      }
    })

    const compra = await tx.compra.create({
      data: {
        mercadoId:        mId,
        bancoId:          bId,
        formaPagamentoId: fpId,
        data:             dataObj,
        total,
        contaVariavelId:  cv.id,
        itens: {
          create: itensValidos.map(i => ({
            produtoId: i.produtoId,
            qtd:       i.qtd,
            preco:     i.preco,
            subtotal:  i.subtotal
          }))
        }
      },
      include: INCLUDE
    })

    // Atualiza a despença para cada item da compra
    for (const item of itensValidos) {
      const existente = await tx.despenca.findFirst({ where: { produtoId: item.produtoId } })
      if (existente) {
        await tx.despenca.update({
          where: { id: existente.id },
          data:  { qtdAtual: Number(existente.qtdAtual) + item.qtd }
        })
      } else {
        const produto = await tx.produto.findUnique({
          where:  { id: item.produtoId },
          select: { unidade: true }
        })
        await tx.despenca.create({
          data: { produtoId: item.produtoId, qtdAtual: item.qtd, unidade: produto?.unidade || null }
        })
      }
    }

    return _fmt(compra)
  })
}

// ─── Remover ──────────────────────────────────────────────────────────────────

async function remover(id) {
  const compra = await prisma.compra.findUnique({
    where:  { id },
    select: { id: true, contaVariavelId: true, itens: { select: { produtoId: true, qtd: true } } }
  })
  if (!compra) throw new NotFoundError('Compra não encontrada.')

  await prisma.$transaction(async (tx) => {
    // Soft-delete movimentação (reverte débito no banco)
    await tx.movimentacao.updateMany({
      where: { contaVariavelId: compra.contaVariavelId, deletadoEm: null },
      data:  { deletadoEm: new Date() }
    })

    // Reverte quantidades na despença (clamp ≥ 0)
    for (const item of compra.itens) {
      const dep = await tx.despenca.findFirst({ where: { produtoId: item.produtoId } })
      if (dep) {
        await tx.despenca.update({
          where: { id: dep.id },
          data:  { qtdAtual: Math.max(0, Number(dep.qtdAtual) - Number(item.qtd)) }
        })
      }
    }

    // Delete compra (CompraItem em cascade)
    await tx.compra.delete({ where: { id } })
    // Delete ContaVariavel
    await tx.contaVariavel.delete({ where: { id: compra.contaVariavelId } })
  })
}

module.exports = { listar, criar, remover }
