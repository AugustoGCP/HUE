const DashboardService = require('../../services/dashboard.service')

const fmtBRL = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

async function saldoCmd() {
  const data = await DashboardService.resumo()

  if (data.bancos.length === 0) {
    return '💰 Nenhum banco cadastrado.'
  }

  let msg = `💰 *Saldo dos Bancos*\n\n`

  data.bancos.forEach(b => {
    const emoji = b.saldo < 0 ? '🔴' : '🟢'
    msg += `${emoji} ${b.nome}: *${fmtBRL(b.saldo)}*\n`
  })

  msg += `─────────────────────\n`
  msg += `*Total: ${fmtBRL(data.totalSaldo)}*`

  return msg
}

module.exports = saldoCmd
