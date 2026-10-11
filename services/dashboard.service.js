const prisma                 = require('../lib/prisma')
const ContasFixasService     = require('./contas-fixas.service')
const ContasVariaveisService = require('./contas-variaveis.service')

const TOLERANCIA_DIVERGENCIA = 0.01

async function resumo(agora) {
  agora = agora || new Date()
  const mes = `${agora.getUTCFullYear()}-${String(agora.getUTCMonth() + 1).padStart(2, '0')}`

  const [bancosRaw, contasFixas, todasVariaveis, movimentacoesRecentes] = await Promise.all([
    prisma.banco.findMany({
      where:   { deletadoEm: null },
      orderBy: { nome: 'asc' },
      include: {
        movimentacoes: { where: { deletadoEm: null }, select: { tipo: true, valor: true } }
      }
    }),
    ContasFixasService.listar(mes),
    prisma.contaVariavel.findMany({
      orderBy: { data: 'desc' },
      include: { categoria: { select: { id: true, nome: true } } }
    }),
    prisma.movimentacao.findMany({
      where:   { deletadoEm: null },
      orderBy: { data: 'desc' },
      take:    10,
      include: { banco: { select: { nome: true } } }
    })
  ])

  const bancos = bancosRaw.map(b => ({
    id:         b.id,
    nome:       b.nome,
    saldo:      b.movimentacoes.reduce((acc, m) =>
                  m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0),
    saldoReal:  b.saldoReal  !== null ? Number(b.saldoReal)  : null,
    saldoRealEm: b.saldoRealEm ?? null
  }))

  const totalSaldo     = bancos.reduce((acc, b) => acc + b.saldo, 0)
  const kpisFixas      = ContasFixasService.calcularKpis(contasFixas)
  const kpisVariaveis  = ContasVariaveisService.calcularKpis(todasVariaveis, agora)
  const totalGastoMes  = parseFloat((kpisFixas.totalPago + kpisVariaveis.totalMes).toFixed(2))

  const contasVencidas       = contasFixas.filter(cf => cf.status === 'VENCIDO')
  const bancosNegativos      = bancos.filter(b => b.saldo < 0)
  const bancosComDivergencia = bancos.filter(b =>
    b.saldoReal !== null && Math.abs(b.saldo - b.saldoReal) > TOLERANCIA_DIVERGENCIA
  )

  const alertas = {
    contasVencidas,
    bancosNegativos,
    bancosComDivergencia,
    total: contasVencidas.length + bancosNegativos.length + bancosComDivergencia.length
  }

  return { totalSaldo, totalGastoMes, bancos, kpisFixas, kpisVariaveis, alertas, movimentacoesRecentes, mes }
}

module.exports = { resumo }
