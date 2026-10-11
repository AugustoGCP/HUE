const prisma                  = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')
const ContasVariaveisService  = require('./contas-variaveis.service')
const DespencaService         = require('./despenca.service')

const INCLUDE = {
  itens: {
    orderBy: { id: 'asc' },
    include: { alimento: true }
  },
  contaVariavel: { select: { id: true, valor: true, descricao: true } }
}

const LABEL_TIPO = {
  CAFE_DA_MANHA: 'Café da Manhã', LANCHE_MANHA: 'Lanche da Manhã',
  ALMOCO: 'Almoço', LANCHE_TARDE: 'Lanche da Tarde', JANTAR: 'Jantar', CEIA: 'Ceia'
}

function _calcSnap(alimento, quantidade) {
  const f  = Number(quantidade) / 100
  const n  = k => parseFloat((Number(alimento[k] ?? 0) * f).toFixed(2))
  return { calorias: n('calorias'), proteina: n('proteina'), carboidrato: n('carboidrato'), gordura: n('gordura') }
}

function _fmtItem(i) {
  return {
    ...i,
    quantidade:  Number(i.quantidade),
    calorias:    Number(i.calorias),
    proteina:    Number(i.proteina),
    carboidrato: Number(i.carboidrato),
    gordura:     Number(i.gordura)
  }
}

function _fmt(r) {
  return {
    ...r,
    labelTipo: LABEL_TIPO[r.tipo] ?? r.tipo,
    itens:     (r.itens || []).map(_fmtItem),
    totais:    calcTotaisRefeicao((r.itens || []).map(_fmtItem))
  }
}

function calcTotaisRefeicao(itens) {
  return itens.reduce((acc, i) => ({
    calorias:    parseFloat((acc.calorias    + i.calorias).toFixed(2)),
    proteina:    parseFloat((acc.proteina    + i.proteina).toFixed(2)),
    carboidrato: parseFloat((acc.carboidrato + i.carboidrato).toFixed(2)),
    gordura:     parseFloat((acc.gordura     + i.gordura).toFixed(2))
  }), { calorias: 0, proteina: 0, carboidrato: 0, gordura: 0 })
}

function calcNutrientesDia(refeicoes) {
  const totais = { calorias: 0, proteina: 0, carboidrato: 0, gordura: 0 }
  for (const r of refeicoes) {
    totais.calorias    += r.totais.calorias
    totais.proteina    += r.totais.proteina
    totais.carboidrato += r.totais.carboidrato
    totais.gordura     += r.totais.gordura
  }
  return {
    calorias:    parseFloat(totais.calorias.toFixed(2)),
    proteina:    parseFloat(totais.proteina.toFixed(2)),
    carboidrato: parseFloat(totais.carboidrato.toFixed(2)),
    gordura:     parseFloat(totais.gordura.toFixed(2))
  }
}

// ─── Listar refeições de um dia ───────────────────────────────────────────────

async function listarDia(data) {
  const [ano, mes, dia] = data.split('-').map(Number)
  const inicio = new Date(Date.UTC(ano, mes - 1, dia, 0, 0, 0))
  const fim    = new Date(Date.UTC(ano, mes - 1, dia, 23, 59, 59, 999))
  const items  = await prisma.refeicao.findMany({
    where:   { data: { gte: inicio, lte: fim } },
    orderBy: [{ data: 'asc' }, { id: 'asc' }],
    include: INCLUDE
  })
  return items.map(_fmt)
}

// ─── Criar refeição ───────────────────────────────────────────────────────────
// itens: [{ alimentoId, quantidade }]
// Para local=FORA: { bancoId, valor } obrigatórios — cria ContaVariavel

async function criar({ data, tipo, local, observacao, itens, bancoId, valor }) {
  if (!data) throw new ValidationError('Data obrigatória.')
  if (!tipo) throw new ValidationError('Tipo de refeição obrigatório.')
  local = local || 'CASA'

  const dataObj = new Date(data)
  if (isNaN(dataObj.getTime())) throw new ValidationError('Data inválida.')

  if (local === 'FORA') {
    // Refeição fora: valida banco e valor, cria ContaVariavel
    const bId  = parseInt(bancoId)
    if (isNaN(bId)) throw new ValidationError('Banco obrigatório para refeição fora.')
    const val  = parseFloat(String(valor ?? '').replace(',', '.'))
    if (isNaN(val) || val <= 0) throw new ValidationError('Valor obrigatório para refeição fora.')

    return prisma.$transaction(async (tx) => {
      const cv = await tx.contaVariavel.create({
        data: {
          descricao: `Refeição — ${LABEL_TIPO[tipo] ?? tipo}`,
          valor:     val,
          data:      dataObj,
          origem:    'REFEICAO',
          status:    'PAGO',
          bancoId:   bId
        }
      })
      await tx.movimentacao.create({
        data: {
          bancoId:         bId,
          tipo:            'DEBITO',
          valor:           val,
          descricao:       `Refeição — ${LABEL_TIPO[tipo] ?? tipo}`,
          data:            dataObj,
          contaVariavelId: cv.id
        }
      })
      const r = await tx.refeicao.create({
        data:    { data: dataObj, tipo, local: 'FORA', observacao: observacao || null, contaVariavelId: cv.id },
        include: INCLUDE
      })
      return _fmt(r)
    })
  }

  // Refeição em casa: valida itens e subtrai despença
  if (!Array.isArray(itens) || itens.length === 0) {
    throw new ValidationError('Adicione pelo menos um item à refeição.')
  }

  const itensValidos = []
  for (let i = 0; i < itens.length; i++) {
    const alimentoId = parseInt(itens[i].alimentoId)
    if (isNaN(alimentoId)) throw new ValidationError(`Item ${i + 1}: alimento inválido.`)
    const qtd = parseFloat(String(itens[i].quantidade ?? '').replace(',', '.'))
    if (isNaN(qtd) || qtd <= 0) throw new ValidationError(`Item ${i + 1}: quantidade inválida.`)
    const alimento = await prisma.alimento.findUnique({ where: { id: alimentoId } })
    if (!alimento) throw new ValidationError(`Item ${i + 1}: alimento não encontrado.`)
    itensValidos.push({ alimento, quantidade: qtd, snap: _calcSnap(alimento, qtd) })
  }

  return prisma.$transaction(async (tx) => {
    const r = await tx.refeicao.create({
      data: {
        data: dataObj, tipo, local: 'CASA', observacao: observacao || null,
        itens: {
          create: itensValidos.map(({ alimento, quantidade, snap }) => ({
            alimentoId: alimento.id, quantidade, ...snap
          }))
        }
      },
      include: INCLUDE
    })

    // Subtrai da despença — avisa mas não falha se alimento não estiver lá
    const naoEncontrados = []
    for (const { alimento, quantidade } of itensValidos) {
      const dep = await tx.despenca.findFirst({
        where: { produto: { nome: { equals: alimento.nome, mode: 'insensitive' } } }
      })
      if (dep) {
        await tx.despenca.update({
          where: { id: dep.id },
          data:  { qtdAtual: Math.max(0, Number(dep.qtdAtual) - quantidade) }
        })
      } else {
        naoEncontrados.push(alimento.nome)
      }
    }

    return { ..._fmt(r), naoEncontradosNaDespenca: naoEncontrados }
  })
}

// ─── Remover refeição ─────────────────────────────────────────────────────────

async function remover(id) {
  const r = await prisma.refeicao.findUnique({
    where:   { id },
    include: { itens: { include: { alimento: true } }, contaVariavel: true }
  })
  if (!r) throw new NotFoundError('Refeição não encontrada.')

  await prisma.$transaction(async (tx) => {
    if (r.local === 'FORA' && r.contaVariavelId) {
      // Reverte débito
      await tx.movimentacao.updateMany({
        where: { contaVariavelId: r.contaVariavelId, deletadoEm: null },
        data:  { deletadoEm: new Date() }
      })
      await tx.refeicao.update({ where: { id }, data: { contaVariavelId: null } })
      await tx.contaVariavel.delete({ where: { id: r.contaVariavelId } })
    }

    // Reverte despença
    if (r.local === 'CASA') {
      for (const item of r.itens) {
        const dep = await tx.despenca.findFirst({
          where: { produto: { nome: { equals: item.alimento.nome, mode: 'insensitive' } } }
        })
        if (dep) {
          await tx.despenca.update({
            where: { id: dep.id },
            data:  { qtdAtual: Number(dep.qtdAtual) + Number(item.quantidade) }
          })
        }
      }
    }

    await tx.refeicao.delete({ where: { id } })
  })
}

module.exports = {
  listarDia, criar, remover,
  calcTotaisRefeicao, calcNutrientesDia,
  LABEL_TIPO
}
