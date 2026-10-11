const prisma = require('../../lib/prisma')

const fmtBRL = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const fmtMes = m => {
  const [y, mo] = m.split('-')
  return new Date(Number(y), Number(mo) - 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

function getMesAtual() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

async function fixasCmd() {
  const mes   = getMesAtual()
  const fixas = await prisma.contaFixa.findMany({
    where:   { mesReferencia: mes },
    orderBy: [{ vencimento: 'asc' }]
  })

  if (fixas.length === 0) {
    return `📋 Nenhuma conta fixa cadastrada para ${fmtMes(mes)}.`
  }

  const vencidas  = fixas.filter(f => f.status === 'VENCIDO')
  const pendentes = fixas.filter(f => f.status === 'PENDENTE')
  const pagas     = fixas.filter(f => f.status === 'PAGO')

  const soma = arr => arr.reduce((s, f) => s + Number(f.valor), 0)

  let msg = `📋 *Contas Fixas — ${fmtMes(mes)}*\n\n`

  if (vencidas.length > 0) {
    msg += `❌ *Vencidas (${vencidas.length}):*\n`
    vencidas.forEach(f => {
      msg += `  • ${f.descricao} — ${fmtBRL(f.valor)} (dia ${f.vencimento})\n`
    })
    msg += `  Total: *${fmtBRL(soma(vencidas))}*\n\n`
  }

  if (pendentes.length > 0) {
    msg += `⏳ *Pendentes (${pendentes.length}):*\n`
    pendentes.forEach(f => {
      msg += `  • ${f.descricao} — ${fmtBRL(f.valor)} (dia ${f.vencimento})\n`
    })
    msg += `  Total: *${fmtBRL(soma(pendentes))}*\n\n`
  }

  if (pagas.length > 0) {
    msg += `✅ *Pagas (${pagas.length}): ${fmtBRL(soma(pagas))}*`
  }

  return msg.trim()
}

module.exports = fixasCmd
