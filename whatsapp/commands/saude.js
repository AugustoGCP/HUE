const DashboardService  = require('../../services/saude-dashboard.service')
const MedidasService    = require('../../services/saude-medidas.service')
const MetasService      = require('../../services/saude-metas.service')
const ExerciciosService = require('../../services/saude-exercicios.service')

function hoje() {
  return new Date().toISOString().slice(0, 10)
}

function fmtN(v, casas = 1) {
  if (v == null) return '—'
  return Number(v).toFixed(casas)
}

// !saude — resumo do dia atual
async function saudeCmd() {
  const r = await DashboardService.resumoDia(hoje())

  const linhas = ['💪 *Resumo de Saúde — Hoje*\n']

  // Balanço calórico
  linhas.push('🔥 *Balanço Calórico*')
  linhas.push(`• Consumidas: ${r.balanco.consumidas} kcal`)
  linhas.push(`• Gastas:     ${r.caloriasGastas} kcal`)
  linhas.push(`• Líquido:    ${r.balanco.liquido} kcal`)
  if (r.balanco.saldo !== null) {
    const emoji = r.balanco.saldo >= 0 ? '✅' : '⚠️'
    linhas.push(`• Saldo:      ${r.balanco.saldo} kcal ${emoji}`)
  }

  // Macros
  linhas.push('\n📊 *Macros*')
  linhas.push(`• Proteína:    ${fmtN(r.nutrientes.proteina)} g`)
  linhas.push(`• Carboidrato: ${fmtN(r.nutrientes.carboidrato)} g`)
  linhas.push(`• Gordura:     ${fmtN(r.nutrientes.gordura)} g`)

  // Última medida
  if (r.ultimaMedida) {
    linhas.push('\n⚖️ *Última Medida*')
    linhas.push(`• Peso: ${fmtN(r.ultimaMedida.peso, 1)} kg`)
    if (r.ultimaMedida.gordura != null)    linhas.push(`• Gordura: ${fmtN(r.ultimaMedida.gordura, 1)}%`)
    if (r.ultimaMedida.massaMagra != null) linhas.push(`• Massa Magra: ${fmtN(r.ultimaMedida.massaMagra, 1)} kg`)
  }

  // Refeições
  if (r.refeicoes.length > 0) {
    linhas.push('\n🍽 *Refeições*')
    for (const ref of r.refeicoes) {
      linhas.push(`• ${ref.labelTipo}: ${ref.totais.calorias} kcal`)
    }
  }

  // Exercícios
  if (r.exercicios.length > 0) {
    linhas.push('\n🏋️ *Exercícios*')
    for (const ex of r.exercicios) {
      linhas.push(`• ${ex.descricao}: ${ex.duracao} min / ${ex.calorias} kcal`)
    }
  }

  return linhas.join('\n')
}

// !peso — última medida
// !peso 78.5 — registra peso
// !peso 78.5 18.5 — registra peso + gordura
async function pesoCmd(args) {
  if (args.length === 0) {
    const m = await MedidasService.ultima()
    if (!m) return '⚖️ Nenhuma medida registrada.'
    const linhas = [`⚖️ *Última Medida* (${m.data.toISOString ? m.data.toISOString().slice(0, 10) : String(m.data).slice(0, 10)})`]
    linhas.push(`• Peso: ${fmtN(m.peso, 1)} kg`)
    if (m.gordura    != null) linhas.push(`• Gordura: ${fmtN(m.gordura, 1)}%`)
    if (m.massaMagra != null) linhas.push(`• Massa Magra: ${fmtN(m.massaMagra, 1)} kg`)
    if (m.cintura    != null) linhas.push(`• Cintura: ${fmtN(m.cintura, 1)} cm`)
    return linhas.join('\n')
  }

  const peso = parseFloat(String(args[0]).replace(',', '.'))
  if (isNaN(peso) || peso <= 0) return '⚠️ Peso inválido. _Ex: !peso 78,5_'

  const gordura = args[1] ? parseFloat(String(args[1]).replace(',', '.')) : undefined

  try {
    const m = await MedidasService.criar({ data: hoje(), peso, gordura, cintura: null, observacao: null })
    const linhas = [`✅ Medida registrada!`]
    linhas.push(`• Peso: ${fmtN(m.peso, 1)} kg`)
    if (m.gordura    != null) linhas.push(`• Gordura: ${fmtN(m.gordura, 1)}%`)
    if (m.massaMagra != null) linhas.push(`• Massa Magra: ${fmtN(m.massaMagra, 1)} kg`)
    return linhas.join('\n')
  } catch (e) {
    return `⚠️ Erro: ${e.message}`
  }
}

// !evolucao — últimas 5 medidas
async function evolucaoCmd() {
  const medidas = await MedidasService.listar()
  if (medidas.length === 0) return '📈 Nenhuma medida registrada ainda.'

  const ultimas = medidas.slice(0, 5)
  const linhas = ['📈 *Evolução Corporal* (últimas 5 medidas)\n']
  for (const m of ultimas) {
    const data = m.data.toISOString ? m.data.toISOString().slice(0, 10) : String(m.data).slice(0, 10)
    let linha = `• ${data}: *${fmtN(m.peso, 1)} kg*`
    if (m.gordura    != null) linha += ` | ${fmtN(m.gordura, 1)}% gord.`
    if (m.massaMagra != null) linha += ` | ${fmtN(m.massaMagra, 1)} kg magra`
    linhas.push(linha)
  }
  return linhas.join('\n')
}

// !meta — exibe meta ativa
async function metaCmd() {
  const meta = await MetasService.getAtiva()
  if (!meta) return '🎯 Nenhuma meta ativa no momento.'

  const linhas = ['🎯 *Meta Ativa*']
  if (meta.descricao)      linhas.push(`_${meta.descricao}_`)
  if (meta.pesoAlvo        != null) linhas.push(`• Peso alvo: ${fmtN(meta.pesoAlvo, 1)} kg`)
  if (meta.gorduraAlvo     != null) linhas.push(`• Gordura alvo: ${fmtN(meta.gorduraAlvo, 1)}%`)
  if (meta.massaMagraAlvo  != null) linhas.push(`• Massa Magra alvo: ${fmtN(meta.massaMagraAlvo, 1)} kg`)
  if (meta.caloriasAlvo    != null) linhas.push(`• Calorias/dia alvo: ${meta.caloriasAlvo} kcal`)

  const inicio = meta.dataInicio.toISOString ? meta.dataInicio.toISOString().slice(0, 10) : String(meta.dataInicio).slice(0, 10)
  linhas.push(`• Início: ${inicio}`)
  if (meta.dataAlvo) {
    const alvo = meta.dataAlvo.toISOString ? meta.dataAlvo.toISOString().slice(0, 10) : String(meta.dataAlvo).slice(0, 10)
    linhas.push(`• Prazo: ${alvo}`)
  }

  // Progresso com última medida
  const m = await MedidasService.ultima()
  if (m) {
    linhas.push('\n📊 *Situação Atual*')
    linhas.push(`• Peso: ${fmtN(m.peso, 1)} kg`)
    if (meta.pesoAlvo != null) {
      const diff = parseFloat((m.peso - meta.pesoAlvo).toFixed(1))
      linhas.push(`  _${diff > 0 ? 'Faltam ' + diff + ' kg a perder' : 'Meta de peso atingida! ✅'}_`)
    }
    if (m.gordura != null && meta.gorduraAlvo != null) {
      const diff = parseFloat((m.gordura - meta.gorduraAlvo).toFixed(1))
      linhas.push(`• Gordura: ${fmtN(m.gordura, 1)}%`)
      linhas.push(`  _${diff > 0 ? 'Faltam ' + diff + '% a perder' : 'Meta de gordura atingida! ✅'}_`)
    }
    if (m.massaMagra != null && meta.massaMagraAlvo != null) {
      const diff = parseFloat((meta.massaMagraAlvo - m.massaMagra).toFixed(1))
      linhas.push(`• Massa Magra: ${fmtN(m.massaMagra, 1)} kg`)
      linhas.push(`  _${diff > 0 ? 'Faltam ' + diff + ' kg a ganhar' : 'Meta de massa magra atingida! ✅'}_`)
    }
  }

  return linhas.join('\n')
}

// !treino <descricao> <duracao> <calorias>
// Ex: !treino "Corrida" 30 350
async function treinoCmd(args) {
  if (args.length < 3) {
    return '⚠️ Uso: *!treino* descrição duração(min) calorias\n_Ex: !treino Corrida 30 350_'
  }

  // Último arg = calorias, penúltimo = duração, resto = descrição
  const calorias  = parseInt(args[args.length - 1])
  const duracao   = parseInt(args[args.length - 2])
  const descricao = args.slice(0, -2).join(' ')

  if (!descricao) return '⚠️ Descrição obrigatória.'
  if (isNaN(duracao)  || duracao <= 0)  return '⚠️ Duração inválida.'
  if (isNaN(calorias) || calorias < 0)  return '⚠️ Calorias inválidas.'

  try {
    const ex = await ExerciciosService.criar({
      data:      hoje(),
      descricao,
      tipo:      'CARDIO',
      duracao,
      calorias,
      observacao: null
    })
    return `✅ Treino registrado!\n• ${ex.descricao}\n• ${ex.duracao} min / ${ex.calorias} kcal`
  } catch (e) {
    return `⚠️ Erro: ${e.message}`
  }
}

module.exports = { saudeCmd, pesoCmd, evolucaoCmd, metaCmd, treinoCmd }
