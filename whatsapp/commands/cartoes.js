const CartoesService = require('../../services/cartoes.service')

const fmtBRL = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const fmtMes = m => {
  const [y, mo] = m.split('-')
  return new Date(Number(y), Number(mo) - 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

async function cartoesCmd() {
  const cartoes = await CartoesService.listar()

  if (cartoes.length === 0) {
    return '💳 Nenhum cartão cadastrado.'
  }

  const mes = CartoesService.getMesAtual()

  let msg = `💳 *Cartões de Crédito — ${fmtMes(mes)}*\n\n`

  cartoes.forEach(c => {
    const percentual   = c.limite > 0 ? Math.round((c.faturaAtual / c.limite) * 100) : 0
    const barraUsada   = percentual >= 80 ? '🔴' : percentual >= 50 ? '🟡' : '🟢'
    const disponivel   = c.limiteDisponivel

    msg += `${barraUsada} *${c.nome}* (vence dia ${c.diaVencimento})\n`
    msg += `  Fatura: ${fmtBRL(c.faturaAtual)} / ${fmtBRL(c.limite)} (${percentual}%)\n`
    msg += `  Disponível: ${fmtBRL(disponivel)}\n\n`
  })

  return msg.trim()
}

module.exports = cartoesCmd
