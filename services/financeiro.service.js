const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')

async function _saldoBanco(bancoId) {
  const movs = await prisma.movimentacao.findMany({
    where:  { bancoId, deletadoEm: null },
    select: { tipo: true, valor: true }
  })
  return movs.reduce((acc, m) =>
    m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)
}

// Retorna o início da semana ISO (segunda-feira 00:00:00 UTC) para uma data.
function inicioSemana(agora) {
  const d   = new Date(Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), agora.getUTCDate()))
  const dow = d.getUTCDay() || 7          // 1 = seg … 7 = dom
  d.setUTCDate(d.getUTCDate() - dow + 1)
  return d
}

// Decide se a receita deve aparecer no card com base na recorrência e lançamentos ativos.
function receitaDeve(r, agora) {
  if (r.lancamentos.length === 0) return true
  if (r.recorrencia === 'UNICA')  return false

  if (r.recorrencia === 'MENSAL') {
    return !r.lancamentos.some(l => {
      const d = new Date(l.data)
      return d.getUTCFullYear() === agora.getUTCFullYear() &&
             d.getUTCMonth()    === agora.getUTCMonth()
    })
  }

  if (r.recorrencia === 'SEMANAL') {
    const inicio = inicioSemana(agora)
    const fim    = new Date(inicio.getTime() + 7 * 86400000)
    return !r.lancamentos.some(l => {
      const d = new Date(l.data)
      return d >= inicio && d < fim
    })
  }

  return true
}

async function listarContasBancarias() {
  const agora = new Date()

  const [bancos, movimentacoes] = await Promise.all([
    prisma.banco.findMany({
      where:   { deletadoEm: null },
      orderBy: { nome: 'asc' },
      include: {
        movimentacoes: { where: { deletadoEm: null }, select: { tipo: true, valor: true } },
        receitas: {
          where:   { ativa: true },
          include: { lancamentos: { where: { deletadoEm: null }, select: { data: true } } },
          orderBy: { descricao: 'asc' }
        }
      }
    }),
    prisma.movimentacao.findMany({
      where:   { deletadoEm: null },
      orderBy: [{ data: 'desc' }, { id: 'desc' }],
      include: { banco: { select: { nome: true } } }
    })
  ])

  const bancosFormatados = bancos.map(banco => {
    const saldo = banco.movimentacoes.reduce((acc, m) =>
      m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)

    return {
      id:          banco.id,
      nome:        banco.nome,
      saldo,
      saldoReal:   banco.saldoReal   != null ? Number(banco.saldoReal)         : null,
      saldoRealEm: banco.saldoRealEm != null ? banco.saldoRealEm.toISOString() : null,
      receitas:    banco.receitas
        .filter(r => receitaDeve(r, agora))
        .map(r => ({
          id:          r.id,
          descricao:   r.descricao,
          valor:       Number(r.valor),
          recorrencia: r.recorrencia,
          diaReceb:    r.diaReceb
        }))
    }
  })

  const movimentacoesFormatadas = movimentacoes.map(m => ({
    id:       m.id,
    bancoId:  m.bancoId,
    data:     m.data,
    descricao:m.descricao,
    banco:    m.banco.nome,
    tipo:     m.tipo,
    valor:    Number(m.valor)
  }))

  return { bancos: bancosFormatados, movimentacoes: movimentacoesFormatadas }
}

async function lancarReceita(receitaId, { valor, data }) {
  if (!data) throw new ValidationError('Informe a data do recebimento.')

  const dataObj = new Date(data)
  if (isNaN(dataObj.getTime())) throw new ValidationError('Data inválida.')

  const receita = await prisma.receita.findFirst({ where: { id: receitaId, ativa: true } })
  if (!receita) throw new NotFoundError('Receita não encontrada ou inativa.')

  const valorNum = (valor !== undefined && valor !== null && valor !== '')
    ? (typeof valor === 'number' ? valor : parseFloat(String(valor).replace(/\./g, '').replace(',', '.')))
    : Number(receita.valor)

  if (isNaN(valorNum) || valorNum <= 0) throw new ValidationError('Informe um valor maior que zero.')

  const { lancamento, movimentacao } = await prisma.$transaction(async (tx) => {
    const mov  = await tx.movimentacao.create({
      data: {
        bancoId:   receita.bancoId,
        tipo:      'CREDITO',
        valor:     valorNum,
        descricao: receita.descricao,
        data:      dataObj
      }
    })
    const lanc = await tx.receitaLancamento.create({
      data: { receitaId, bancoId: receita.bancoId, valor: valorNum, data: dataObj, movimentacaoId: mov.id }
    })
    return { lancamento: lanc, movimentacao: mov }
  })

  const novoSaldo = await _saldoBanco(receita.bancoId)

  return {
    lancamento: {
      id:        lancamento.id,
      receitaId: lancamento.receitaId,
      bancoId:   lancamento.bancoId,
      valor:     Number(lancamento.valor),
      data:      lancamento.data
    },
    movimentacao: {
      id:    movimentacao.id,
      tipo:  movimentacao.tipo,
      valor: Number(movimentacao.valor)
    },
    novoSaldo
  }
}

async function excluirMovimentacao(id) {
  const mov = await prisma.movimentacao.findFirst({ where: { id, deletadoEm: null } })
  if (!mov) throw new NotFoundError('Movimentação não encontrada.')

  await prisma.$transaction(async (tx) => {
    await tx.movimentacao.update({ where: { id }, data: { deletadoEm: new Date() } })
    await tx.receitaLancamento.updateMany({
      where: { movimentacaoId: id, deletadoEm: null },
      data:  { deletadoEm: new Date() }
    })

    // Reverte o status da conta vinculada (a baixa está sendo desfeita)
    if (mov.contaFixaId != null) {
      await tx.contaFixa.update({ where: { id: mov.contaFixaId }, data: { status: 'PENDENTE' } })
    }
    if (mov.contaVariavelId != null) {
      await tx.contaVariavel.update({ where: { id: mov.contaVariavelId }, data: { status: 'PENDENTE' } })
    }
  })

  const novoSaldo = await _saldoBanco(mov.bancoId)

  return { ok: true, bancoId: mov.bancoId, valor: Number(mov.valor), tipo: mov.tipo, novoSaldo }
}

async function conciliarConta(id, saldoRealRaw) {
  const valor = typeof saldoRealRaw === 'number' ? saldoRealRaw : parseFloat(String(saldoRealRaw).replace(/\./g, '').replace(',', '.'))
  if (isNaN(valor)) throw new ValidationError('Saldo inválido.')

  try {
    const banco = await prisma.banco.update({
      where: { id },
      data:  { saldoReal: valor, saldoRealEm: new Date() }
    })
    return { ok: true, saldoReal: Number(banco.saldoReal), saldoRealEm: banco.saldoRealEm }
  } catch (e) {
    if (e.code === 'P2025') throw new NotFoundError('Banco não encontrado.')
    throw e
  }
}

module.exports = { listarContasBancarias, lancarReceita, excluirMovimentacao, conciliarConta }
