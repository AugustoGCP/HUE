const prisma = require('../lib/prisma')
const { ValidationError, NotFoundError } = require('../lib/errors')

const TIPOS = ['RECORRENTE', 'PARCELADO', 'UNICO']

const INCLUDE_CARTAO = {
  banco: { select: { id: true, nome: true } }
}

const INCLUDE_LANCAMENTO = {
  categoria: { select: { id: true, nome: true } }
}

function getMesAtual() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * Retorna true se o lançamento está ativo no mês informado (formato YYYY-MM).
 */
function isLancamentoAtivo(lancamento, mes) {
  if (lancamento.mesInicio > mes) return false

  switch (lancamento.tipo) {
    case 'RECORRENTE':
      return true
    case 'UNICO':
      return lancamento.mesInicio === mes
    case 'PARCELADO': {
      const [y, m] = lancamento.mesInicio.split('-').map(Number)
      const endDate = new Date(y, m - 1 + lancamento.totalParcelas - 1)
      const mesFim = `${endDate.getFullYear()}-${String(endDate.getMonth() + 1).padStart(2, '0')}`
      return mes <= mesFim
    }
  }
  return false
}

/**
 * Calcula o valor total da fatura de um cartão para um determinado mês,
 * somando apenas os lançamentos ativos e não deletados naquele mês.
 */
function calcularFatura(lancamentos, mes) {
  return lancamentos
    .filter(l => !l.deletadoEm)
    .filter(l => isLancamentoAtivo(l, mes))
    .reduce((sum, l) => sum + Number(l.valor), 0)
}

/**
 * Calcula o saldo comprometido do cartão: quanto do limite está bloqueado pelos
 * lançamentos ativos no mês informado (padrão: mês atual).
 *
 * Regras:
 *  - RECORRENTE: bloqueia o valor mensal (renovado todo mês).
 *  - ÚNICO:      bloqueia o valor (apenas no mês de início).
 *  - PARCELADO:  bloqueia valor × parcelas_restantes (toda a dívida futura).
 */
function calcularSaldoComprometido(lancamentos, mes) {
  const mesRef = mes || getMesAtual()
  return lancamentos
    .filter(l => !l.deletadoEm && isLancamentoAtivo(l, mesRef))
    .reduce((sum, l) => {
      if (l.tipo === 'PARCELADO') {
        const [y, m]   = l.mesInicio.split('-').map(Number)
        const [cy, cm] = mesRef.split('-').map(Number)
        const elapsed  = (cy - y) * 12 + (cm - m)
        const restantes = Math.max(1, l.totalParcelas - elapsed)
        return sum + Number(l.valor) * restantes
      }
      return sum + Number(l.valor)
    }, 0)
}

/**
 * Recalcula e atualiza o valor da ContaFixa vinculada ao cartão para o mês dado.
 * Usa a instância de prisma passada para suportar uso dentro de transações.
 */
async function recalcularContaFixaMes(cartaoId, mes, tx = prisma) {
  const cf = await tx.contaFixa.findFirst({ where: { cartaoId, mesReferencia: mes } })
  if (!cf) return

  const lancamentos = await tx.lancamentoCartao.findMany({
    where: { cartaoId, deletadoEm: null }
  })
  const valor = calcularFatura(lancamentos, mes)

  await tx.contaFixa.update({ where: { id: cf.id }, data: { valor } })
}

// ─── Cartões ─────────────────────────────────────────────────────────────────

async function listar() {
  const mes = getMesAtual()
  const cartoes = await prisma.cartaoCredito.findMany({
    where:   { deletadoEm: null },
    orderBy: { nome: 'asc' },
    include: {
      ...INCLUDE_CARTAO,
      lancamentos: { where: { deletadoEm: null }, include: INCLUDE_LANCAMENTO },
      contasFixas: { where: { mesReferencia: mes } }
    }
  })
  return cartoes.map(c => {
    const limiteNum          = Number(c.limite)
    const saldoComprometido  = calcularSaldoComprometido(c.lancamentos, mes)
    return {
      ...c,
      limite:             limiteNum,
      faturaAtual:        calcularFatura(c.lancamentos, mes),
      saldoComprometido,
      limiteDisponivel:   limiteNum - saldoComprometido,
      contaFixaMes:       c.contasFixas[0] ?? null
    }
  })
}

async function criar({ nome, limite, diaVencimento, bancoId }) {
  if (!nome || !String(nome).trim()) throw new ValidationError('Nome obrigatório.')

  const limiteNum = parseFloat(String(limite ?? '').replace(',', '.'))
  if (isNaN(limiteNum) || limiteNum <= 0) throw new ValidationError('Limite deve ser maior que zero.')

  const diaNum = parseInt(diaVencimento)
  if (isNaN(diaNum) || diaNum < 1 || diaNum > 31) throw new ValidationError('Dia de vencimento deve ser entre 1 e 31.')

  const bId = bancoId ? (parseInt(bancoId) || null) : null
  const mes  = getMesAtual()

  return prisma.$transaction(async (tx) => {
    const cartao = await tx.cartaoCredito.create({
      data: {
        nome:          String(nome).trim(),
        limite:        limiteNum,
        diaVencimento: diaNum,
        bancoId:       bId
      },
      include: INCLUDE_CARTAO
    })

    const cat = await tx.categoria.upsert({
      where:  { nome: 'Cartão de Crédito' },
      create: { nome: 'Cartão de Crédito' },
      update: {}
    })

    // $executeRaw bypasses the @prisma/adapter-pg Decimal(0) bug (P2011)
    await tx.$executeRaw`
      INSERT INTO "ContaFixa" (descricao, valor, vencimento, recorrencia, "mesReferencia", "bancoId", "cartaoId", "categoriaId", "criadoEm", status)
      VALUES (
        ${`Fatura ${cartao.nome}`},
        0,
        ${diaNum},
        'MENSAL'::"Recorrencia",
        ${mes},
        ${bId},
        ${cartao.id},
        ${cat.id},
        NOW(),
        'PENDENTE'::"StatusConta"
      )
    `

    return { ...cartao, limite: Number(cartao.limite), faturaAtual: 0 }
  })
}

async function remover(id) {
  const cartao = await prisma.cartaoCredito.findUnique({ where: { id } })
  if (!cartao) throw new NotFoundError('Cartão não encontrado.')
  if (cartao.deletadoEm) throw new NotFoundError('Cartão não encontrado.')

  await prisma.cartaoCredito.update({
    where: { id },
    data:  { deletadoEm: new Date() }
  })
}

// ─── Lançamentos ─────────────────────────────────────────────────────────────

async function listarLancamentos(cartaoId) {
  return prisma.lancamentoCartao.findMany({
    where:   { cartaoId, deletadoEm: null },
    orderBy: [{ mesInicio: 'desc' }, { id: 'desc' }],
    include: INCLUDE_LANCAMENTO
  })
}

async function adicionarLancamento({ cartaoId, descricao, valor, tipo, totalParcelas, mesInicio, categoriaId }) {
  const cartao = await prisma.cartaoCredito.findUnique({ where: { id: cartaoId } })
  if (!cartao || cartao.deletadoEm) throw new NotFoundError('Cartão não encontrado.')

  if (!descricao || !String(descricao).trim()) throw new ValidationError('Descrição obrigatória.')

  const valorNum = parseFloat(String(valor ?? '').replace(',', '.'))
  if (isNaN(valorNum) || valorNum <= 0) throw new ValidationError('Valor deve ser maior que zero.')

  if (!TIPOS.includes(tipo)) throw new ValidationError('Tipo inválido.')

  const mes = mesInicio || getMesAtual()
  if (!/^\d{4}-\d{2}$/.test(mes)) throw new ValidationError('Mês de início inválido (YYYY-MM).')

  let parcelas = null
  if (tipo === 'PARCELADO') {
    parcelas = parseInt(totalParcelas)
    if (isNaN(parcelas) || parcelas < 2) throw new ValidationError('Parcelado requer pelo menos 2 parcelas.')
  }

  const catId = categoriaId ? (parseInt(categoriaId) || null) : null

  // Calcula o compromisso do novo lançamento para verificar o limite
  const novoCompromisso = tipo === 'PARCELADO' ? valorNum * parcelas : valorNum

  return prisma.$transaction(async (tx) => {
    // Verifica limite disponível antes de criar
    const lancamentosAtivos = await tx.lancamentoCartao.findMany({
      where: { cartaoId, deletadoEm: null }
    })
    const saldoAtual = calcularSaldoComprometido(lancamentosAtivos)
    if (saldoAtual + novoCompromisso > Number(cartao.limite)) {
      const disponivel = Number(cartao.limite) - saldoAtual
      throw new ValidationError(
        `Limite insuficiente. Disponível: R$ ${disponivel.toFixed(2).replace('.', ',')}`
      )
    }

    const lancamento = await tx.lancamentoCartao.create({
      data: {
        cartaoId,
        descricao:     String(descricao).trim(),
        valor:         valorNum,
        tipo,
        totalParcelas: parcelas,
        mesInicio:     mes,
        categoriaId:   catId
      },
      include: INCLUDE_LANCAMENTO
    })

    await recalcularContaFixaMes(cartaoId, getMesAtual(), tx)

    return lancamento
  })
}

async function removerLancamento(id) {
  const lanc = await prisma.lancamentoCartao.findUnique({ where: { id } })
  if (!lanc || lanc.deletadoEm) throw new NotFoundError('Lançamento não encontrado.')

  return prisma.$transaction(async (tx) => {
    await tx.lancamentoCartao.update({
      where: { id },
      data:  { deletadoEm: new Date() }
    })

    await recalcularContaFixaMes(lanc.cartaoId, getMesAtual(), tx)
  })
}

module.exports = {
  listar,
  criar,
  remover,
  listarLancamentos,
  adicionarLancamento,
  removerLancamento,
  calcularFatura,
  calcularSaldoComprometido,
  isLancamentoAtivo,
  getMesAtual
}
