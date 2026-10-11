const DashboardService = require('../../services/dashboard.service')
const prisma           = require('../../lib/prisma')

const fmtBRL = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const fmtMes = m => {
  const [y, mo] = m.split('-')
  return new Date(Number(y), Number(mo) - 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

function getMesAtual() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// ─── !resumo (geral) ──────────────────────────────────────────────────────────

async function resumoGeral() {
  const data = await DashboardService.resumo()

  let msg = `📊 *Resumo Geral — ${fmtMes(data.mes)}*\n\n`

  msg += `💰 *Saldo dos Bancos*\n`
  if (data.bancos.length === 0) {
    msg += `  Nenhum banco cadastrado.\n`
  } else {
    data.bancos.forEach(b => {
      msg += `  • ${b.nome}: ${fmtBRL(b.saldo)}\n`
    })
    msg += `  *Patrimônio: ${fmtBRL(data.totalSaldo)}*\n`
  }

  msg += `\n📋 *Contas Fixas*\n`
  msg += `  • Pago: ${fmtBRL(data.kpisFixas.pago)}\n`
  msg += `  • Pendente: ${fmtBRL(data.kpisFixas.pendente)}\n`
  if (data.kpisFixas.vencido > 0) {
    msg += `  • ⚠️ Vencido: ${fmtBRL(data.kpisFixas.vencido)}\n`
  }

  msg += `\n💸 *Contas Variáveis* (${data.kpisVariaveis.lancamentos} lançamentos)\n`
  msg += `  • Total do mês: ${fmtBRL(data.kpisVariaveis.totalMes)}\n`
  msg += `  • Maior categoria: ${data.kpisVariaveis.maiorCat}\n`

  if (data.alertas.total > 0) {
    msg += `\n⚠️ *Atenção: ${data.alertas.total} alerta(s) no dashboard*`
  }

  return msg
}

// ─── !resumo [banco] ─────────────────────────────────────────────────────────

async function resumoBanco(nomeBanco) {
  const mes = getMesAtual()

  const bancos = await prisma.banco.findMany({
    where:   { deletadoEm: null },
    include: { movimentacoes: { where: { deletadoEm: null }, select: { tipo: true, valor: true } } }
  })

  const banco = bancos.find(b =>
    b.nome.toLowerCase().includes(nomeBanco.toLowerCase())
  )

  if (!banco) {
    const nomes = bancos.map(b => b.nome).join(', ')
    return `❌ Banco "${nomeBanco}" não encontrado.\n\nBancos disponíveis: ${nomes || 'nenhum'}`
  }

  const saldo = banco.movimentacoes.reduce((acc, m) =>
    m.tipo === 'CREDITO' ? acc + Number(m.valor) : acc - Number(m.valor), 0)

  // Contas fixas do banco no mês
  const fixas = await prisma.contaFixa.findMany({
    where: { bancoId: banco.id, mesReferencia: mes }
  })
  const fixasPagas     = fixas.filter(f => f.status === 'PAGO')
  const fixasPendentes = fixas.filter(f => f.status === 'PENDENTE')
  const fixasVencidas  = fixas.filter(f => f.status === 'VENCIDO')
  const totalFixas     = fixas.reduce((s, f) => s + Number(f.valor), 0)

  // Contas variáveis do banco no mês
  const [ano, mo]  = mes.split('-').map(Number)
  const inicioMes  = new Date(ano, mo - 1, 1)
  const fimMes     = new Date(ano, mo, 0, 23, 59, 59, 999)
  const variaveis  = await prisma.contaVariavel.findMany({
    where: { bancoId: banco.id, data: { gte: inicioMes, lte: fimMes } }
  })
  const totalVariaveis = variaveis.reduce((s, v) => s + Number(v.valor), 0)

  let msg = `📊 *Resumo — ${banco.nome} — ${fmtMes(mes)}*\n\n`
  msg += `💰 Saldo atual: *${fmtBRL(saldo)}*\n\n`

  msg += `📋 *Contas Fixas* (${fixas.length})\n`
  if (fixasVencidas.length > 0)  msg += `  • ❌ Vencidas: ${fixasVencidas.length} — ${fmtBRL(fixasVencidas.reduce((s, f) => s + Number(f.valor), 0))}\n`
  if (fixasPendentes.length > 0) msg += `  • ⏳ Pendentes: ${fixasPendentes.length} — ${fmtBRL(fixasPendentes.reduce((s, f) => s + Number(f.valor), 0))}\n`
  if (fixasPagas.length > 0)     msg += `  • ✅ Pagas: ${fixasPagas.length} — ${fmtBRL(fixasPagas.reduce((s, f) => s + Number(f.valor), 0))}\n`

  msg += `\n💸 *Contas Variáveis*: ${fmtBRL(totalVariaveis)} (${variaveis.length} lançamentos)\n`
  msg += `\n📉 *Total saídas do mês: ${fmtBRL(totalFixas + totalVariaveis)}*`

  return msg
}

// ─── Exportado ────────────────────────────────────────────────────────────────

async function resumoCmd(args) {
  if (args.length === 0) return resumoGeral()
  return resumoBanco(args.join(' '))
}

module.exports = resumoCmd
