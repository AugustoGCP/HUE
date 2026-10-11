const cron           = require('node-cron')
const SistemaService = require('../services/sistema.service')
const CartoesService = require('../services/cartoes.service')
const DashboardService = require('../services/dashboard.service')
const DespencaService  = require('../services/despenca.service')
const prisma         = require('../lib/prisma')

const fmtBRL = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const fmtMes = m => {
  const [y, mo] = m.split('-')
  return new Date(Number(y), Number(mo) - 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })
}

function getMesAtual() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function getMesAnterior() {
  const d = new Date()
  d.setDate(1)
  d.setMonth(d.getMonth() - 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// ─── Verifica se o bot está ativo e retorna o número autorizado ───────────────

async function getNumeroAtivo() {
  const ativo  = await SistemaService.isAtivo()
  if (!ativo) return null
  return SistemaService.getNumeroAutorizado()
}

// ─── Alerta diário: contas fixas vencendo ou vencidas ────────────────────────

async function alertasVencimento(client) {
  try {
    const numero = await getNumeroAtivo()
    if (!numero) return

    const alertaDias = await SistemaService.getAlertaDias()
    const hoje       = new Date()
    const diaHoje    = hoje.getDate()
    const mes        = getMesAtual()

    const fixas = await prisma.contaFixa.findMany({
      where: { mesReferencia: mes, status: { in: ['PENDENTE', 'VENCIDO'] } },
      orderBy: { vencimento: 'asc' }
    })

    const vencidas = fixas.filter(f => f.status === 'VENCIDO')
    const proximas = fixas.filter(f => {
      if (f.status !== 'PENDENTE') return false
      const dias = f.vencimento - diaHoje
      return dias >= 0 && dias <= alertaDias
    })

    if (vencidas.length === 0 && proximas.length === 0) return

    let msg = `⚠️ *Alertas de Vencimento*\n\n`

    if (vencidas.length > 0) {
      msg += `❌ *Vencidas (${vencidas.length}):*\n`
      vencidas.forEach(f => {
        msg += `  • ${f.descricao} — ${fmtBRL(f.valor)}\n`
      })
      msg += '\n'
    }

    if (proximas.length > 0) {
      msg += `⏳ *Vencendo em breve:*\n`
      proximas.forEach(f => {
        const dias = f.vencimento - diaHoje
        const quando = dias === 0
          ? 'hoje'
          : dias === 1 ? 'amanhã' : `em ${dias} dias (dia ${f.vencimento})`
        msg += `  • ${f.descricao} — ${fmtBRL(f.valor)} — vence ${quando}\n`
      })
    }

    await client.sendMessage(`${numero}@c.us`, msg.trim())
  } catch (e) {
    console.error('[WhatsApp Scheduler] Erro no alerta diário:', e)
  }
}

// ─── Resumo mensal (enviado no dia 1 às 9h, referente ao mês anterior) ────────

async function resumoMensal(client) {
  try {
    const numero = await getNumeroAtivo()
    if (!numero) return

    const mesAnterior = getMesAnterior()
    const data        = await DashboardService.resumo(new Date(`${mesAnterior}-15`))

    let msg = `📊 *Resumo do Mês — ${fmtMes(mesAnterior)}*\n\n`

    msg += `💰 *Patrimônio Total: ${fmtBRL(data.totalSaldo)}*\n\n`

    msg += `📋 *Contas Fixas*\n`
    msg += `  • Pago: ${fmtBRL(data.kpisFixas.pago)}\n`
    msg += `  • Pendente: ${fmtBRL(data.kpisFixas.pendente)}\n`
    if (data.kpisFixas.vencido > 0) {
      msg += `  • ⚠️ Vencido: ${fmtBRL(data.kpisFixas.vencido)}\n`
    }

    msg += `\n💸 *Contas Variáveis*\n`
    msg += `  • Total: ${fmtBRL(data.kpisVariaveis.totalMes)}\n`
    msg += `  • Lançamentos: ${data.kpisVariaveis.lancamentos}\n`
    msg += `  • Maior categoria: ${data.kpisVariaveis.maiorCat}\n`

    msg += `\n🏦 *Saldo por Banco*\n`
    data.bancos.forEach(b => {
      const emoji = b.saldo < 0 ? '🔴' : '🟢'
      msg += `  ${emoji} ${b.nome}: ${fmtBRL(b.saldo)}\n`
    })

    await client.sendMessage(`${numero}@c.us`, msg.trim())
  } catch (e) {
    console.error('[WhatsApp Scheduler] Erro no resumo mensal:', e)
  }
}

// ─── Relatório de cartões (enviado no dia 5 às 9h) ───────────────────────────

async function relatorioCartoes(client) {
  try {
    const numero = await getNumeroAtivo()
    if (!numero) return

    const cartoes = await CartoesService.listar()
    if (cartoes.length === 0) return

    const mes = getMesAtual()

    let msg = `💳 *Faturas dos Cartões — ${fmtMes(mes)}*\n\n`

    cartoes.forEach(c => {
      const pct   = c.limite > 0 ? Math.round((c.faturaAtual / c.limite) * 100) : 0
      const emoji = pct >= 80 ? '🔴' : pct >= 50 ? '🟡' : '🟢'
      msg += `${emoji} *${c.nome}* (vence dia ${c.diaVencimento})\n`
      msg += `  Fatura: ${fmtBRL(c.faturaAtual)} / ${fmtBRL(c.limite)} (${pct}%)\n`
      msg += `  Disponível: ${fmtBRL(c.limiteDisponivel)}\n\n`
    })

    await client.sendMessage(`${numero}@c.us`, msg.trim())
  } catch (e) {
    console.error('[WhatsApp Scheduler] Erro no relatório de cartões:', e)
  }
}

// ─── Alerta semanal: itens da despença em falta ou com estoque baixo ──────────

async function alertaDespenca(client) {
  try {
    const numero = await getNumeroAtivo()
    if (!numero) return

    const itens    = await DespencaService.listar()
    const precisam = itens.filter(i => i.status !== 'OK')

    if (precisam.length === 0) return

    const esgotados = precisam.filter(i => i.status === 'ESGOTADO')
    const baixos    = precisam.filter(i => i.status === 'BAIXO')

    const fmtQtd = (qtd, unidade) => {
      const n = Number(qtd)
      const s = n % 1 === 0 ? String(n) : n.toLocaleString('pt-BR')
      return unidade ? `${s} ${unidade}` : s
    }

    let msg = `🛒 *Alerta de Despença*\n\n`

    if (esgotados.length > 0) {
      msg += `🔴 *Esgotados (${esgotados.length}):*\n`
      esgotados.forEach(i => { msg += `  • ${i.produto.nome}\n` })
      msg += '\n'
    }

    if (baixos.length > 0) {
      msg += `🟡 *Estoque baixo (${baixos.length}):*\n`
      baixos.forEach(i => {
        msg += `  • ${i.produto.nome} — ${fmtQtd(i.qtdAtual, i.unidade)} (mín: ${fmtQtd(i.qtdMinima, i.unidade)})\n`
      })
      msg += '\n'
    }

    msg += `Use *!lista* para ver a lista de compras completa.`

    await client.sendMessage(`${numero}@c.us`, msg.trim())
  } catch (e) {
    console.error('[WhatsApp Scheduler] Erro no alerta de despença:', e)
  }
}

// ─── Registra todos os cron jobs ─────────────────────────────────────────────

function iniciar(client) {
  // Alertas de vencimento — todo dia às 8h
  cron.schedule('0 8 * * *', () => alertasVencimento(client), {
    timezone: 'America/Sao_Paulo'
  })

  // Resumo mensal — dia 1 de cada mês às 9h
  cron.schedule('0 9 1 * *', () => resumoMensal(client), {
    timezone: 'America/Sao_Paulo'
  })

  // Relatório de cartões — dia 5 de cada mês às 9h
  cron.schedule('0 9 5 * *', () => relatorioCartoes(client), {
    timezone: 'America/Sao_Paulo'
  })

  // Alerta de despença — toda segunda-feira às 8h
  cron.schedule('0 8 * * 1', () => alertaDespenca(client), {
    timezone: 'America/Sao_Paulo'
  })

  console.log('[WhatsApp Scheduler] Cron jobs registrados.')
}

module.exports = { iniciar, alertasVencimento, resumoMensal, relatorioCartoes, alertaDespenca }
