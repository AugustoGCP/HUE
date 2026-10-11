const DespencaService = require('../../services/despenca.service')

const fmtQtd = (qtd, unidade) => {
  const n = Number(qtd)
  const s = n % 1 === 0 ? String(n) : n.toLocaleString('pt-BR')
  return unidade ? `${s} ${unidade}` : s
}

// ─── !despenca — estado completo da despença ──────────────────────────────────

async function despencaCmd() {
  const itens = await DespencaService.listar()

  if (itens.length === 0) {
    return '🏪 *Despença*\n\nNenhum item cadastrado.'
  }

  const esgotados = itens.filter(i => i.status === 'ESGOTADO')
  const baixos    = itens.filter(i => i.status === 'BAIXO')
  const ok        = itens.filter(i => i.status === 'OK')

  let msg = `🏪 *Despença* (${itens.length} itens)\n`

  if (esgotados.length > 0) {
    msg += `\n🔴 *Esgotados (${esgotados.length}):*\n`
    esgotados.forEach(i => {
      msg += `  • ${i.produto.nome} (${fmtQtd(i.qtdAtual, i.unidade)})\n`
    })
  }

  if (baixos.length > 0) {
    msg += `\n🟡 *Estoque baixo (${baixos.length}):*\n`
    baixos.forEach(i => {
      msg += `  • ${i.produto.nome} — ${fmtQtd(i.qtdAtual, i.unidade)} (mín: ${fmtQtd(i.qtdMinima, i.unidade)})\n`
    })
  }

  if (ok.length > 0) {
    msg += `\n🟢 *OK (${ok.length}):*\n`
    ok.forEach(i => {
      msg += `  • ${i.produto.nome} — ${fmtQtd(i.qtdAtual, i.unidade)}\n`
    })
  }

  return msg.trim()
}

// ─── !lista — apenas itens que precisam ser comprados ────────────────────────

async function listaCmd() {
  const itens = await DespencaService.listar()

  const precisam = itens.filter(i => i.status !== 'OK')

  if (precisam.length === 0) {
    return '📋 *Lista de Compras*\n\n✅ Despença abastecida! Nenhum item em falta.'
  }

  const esgotados = precisam.filter(i => i.status === 'ESGOTADO')
  const baixos    = precisam.filter(i => i.status === 'BAIXO')

  let msg = `📋 *Lista de Compras (${precisam.length} itens)*\n`

  esgotados.forEach(i => {
    msg += `\n🔴 ${i.produto.nome}`
    if (i.unidade) msg += ` (${i.unidade})`
  })

  baixos.forEach(i => {
    msg += `\n🟡 ${i.produto.nome} — tem ${fmtQtd(i.qtdAtual, i.unidade)}, mín: ${fmtQtd(i.qtdMinima, i.unidade)}`
  })

  return msg.trim()
}

module.exports = { despencaCmd, listaCmd, fmtQtd }
