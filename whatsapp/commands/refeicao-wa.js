const prisma           = require('../../lib/prisma')
const RefeicoesService = require('../../services/saude-refeicoes.service')
const BancosService    = require('../../services/bancos.service')

const TIPOS = {
  cafe:    'CAFE_DA_MANHA', 'café': 'CAFE_DA_MANHA',
  lanche:  'LANCHE_MANHA',
  almoco:  'ALMOCO',  'almoço': 'ALMOCO',
  tarde:   'LANCHE_TARDE',
  janta:   'JANTAR', jantar: 'JANTAR',
  ceia:    'CEIA'
}

const LABEL_TIPO = RefeicoesService.LABEL_TIPO

function hoje() {
  return new Date().toISOString().slice(0, 10)
}

function parseTipo(arg) {
  return TIPOS[arg.toLowerCase()] || null
}

function fmtN(v) {
  return Number(v).toFixed(1)
}

/**
 * !refeicao <tipo>                    → refeição em casa (multi-step)
 * !refeicao <tipo> fora <banco> <valor>  → refeição fora (imediato)
 *
 * Exemplos:
 *   !refeicao almoco
 *   !refeicao janta fora Nubank 45,90
 */
async function iniciarRefeicao(msg, args, from, refeicaoEmAndamento) {
  if (args.length === 0) {
    return msg.reply(
      '⚠️ Uso:\n' +
      '• *!refeicao* tipo\n' +
      '  _Ex: !refeicao almoco_\n' +
      '• *!refeicao* tipo fora banco valor\n' +
      '  _Ex: !refeicao janta fora Nubank 45,90_\n\n' +
      '_Tipos: cafe, lanche, almoco, tarde, janta, ceia_'
    )
  }

  const tipoArg = args[0]
  const tipo    = parseTipo(tipoArg)
  if (!tipo) {
    return msg.reply(
      `⚠️ Tipo inválido: "${tipoArg}"\nTipos: cafe, lanche, almoco, tarde, janta, ceia`
    )
  }

  // Refeição fora: !refeicao janta fora Nubank 45,90
  if (args[1] && args[1].toLowerCase() === 'fora') {
    const bancoNome = args[2]
    const valorStr  = args[3]
    if (!bancoNome || !valorStr) {
      return msg.reply('⚠️ Uso: !refeicao tipo fora banco valor\n_Ex: !refeicao janta fora Nubank 45,90_')
    }

    const bancos = await BancosService.listar()
    const banco  = bancos.find(b => b.nome.toLowerCase().includes(bancoNome.toLowerCase()))
    if (!banco) {
      const nomes = bancos.map(b => b.nome).join(', ')
      return msg.reply(`❌ Banco "${bancoNome}" não encontrado.\nBancos disponíveis: ${nomes || 'nenhum'}`)
    }

    const valor = parseFloat(String(valorStr).replace(',', '.'))
    if (isNaN(valor) || valor <= 0) {
      return msg.reply('⚠️ Valor inválido.')
    }

    try {
      const r = await RefeicoesService.criar({
        data:    hoje(),
        tipo,
        local:   'FORA',
        bancoId: banco.id,
        valor
      })
      return msg.reply(
        `✅ Refeição registrada!\n• ${LABEL_TIPO[tipo]} — Fora\n• Valor: R$ ${valor.toFixed(2).replace('.', ',')}\n• Banco: ${banco.nome}`
      )
    } catch (e) {
      return msg.reply(`⚠️ Erro: ${e.message}`)
    }
  }

  // Refeição em casa: inicia fluxo multi-step
  refeicaoEmAndamento.set(from, {
    tipo,
    itens: []  // { alimentoId, alimentoNome, quantidade }
  })

  await msg.reply(
    `🍽 *${LABEL_TIPO[tipo]}* — iniciada!\n\n` +
    `Envie os alimentos no formato:\n` +
    `*nome quantidade*\n` +
    `_Ex: frango 150_\n\n` +
    `Quando terminar, envie *PRONTO*\n` +
    `Para cancelar, envie *CANCELAR*`
  )
}

async function handleRefeicaoState(msg, text, from, state, refeicaoEmAndamento) {
  if (/^cancelar$/i.test(text)) {
    refeicaoEmAndamento.delete(from)
    await msg.reply('❌ Refeição cancelada.')
    return
  }

  if (/^pronto$/i.test(text)) {
    if (state.itens.length === 0) {
      await msg.reply('⚠️ Adicione pelo menos um alimento antes de finalizar.')
      return
    }

    // Mostra resumo
    const linhas = [`🍽 *${LABEL_TIPO[state.tipo]}* — Resumo\n`]
    let totalKcal = 0
    for (const item of state.itens) {
      const alimento = await prisma.alimento.findUnique({ where: { id: item.alimentoId } })
      if (!alimento) continue
      const kcal = parseFloat((alimento.calorias * item.quantidade / 100).toFixed(1))
      totalKcal += kcal
      linhas.push(`• ${alimento.nome}: ${item.quantidade}g → ${kcal} kcal`)
    }
    linhas.push(`\nTotal: *${totalKcal.toFixed(1)} kcal*`)
    linhas.push('\nResponda *SIM* para confirmar ou *NÃO* para cancelar.')

    await msg.reply(linhas.join('\n'))

    // Cria pendingConfirmation via callback retornado
    state.pronto = true
    return { confirmar: async () => {
      try {
        const r = await RefeicoesService.criar({
          data:  hoje(),
          tipo:  state.tipo,
          local: 'CASA',
          itens: state.itens.map(i => ({ alimentoId: i.alimentoId, quantidade: i.quantidade }))
        })
        refeicaoEmAndamento.delete(from)
        let resp = `✅ Refeição registrada!\n• ${LABEL_TIPO[state.tipo]}\n• ${r.totais.calorias} kcal total`
        if (r.naoEncontradosNaDespenca?.length) {
          resp += `\n⚠️ Não encontrado na despença: ${r.naoEncontradosNaDespenca.join(', ')}`
        }
        return resp
      } catch (e) {
        refeicaoEmAndamento.delete(from)
        return `⚠️ Erro ao salvar: ${e.message}`
      }
    }, cancelar: () => { refeicaoEmAndamento.delete(from) } }
  }

  // Adicionar item: "alimento quantidade"
  const partes = text.trim().split(/\s+/)
  if (partes.length < 2) {
    await msg.reply('⚠️ Formato: nome quantidade\n_Ex: frango 150_')
    return
  }

  const qtdStr    = partes[partes.length - 1]
  const nomeArg   = partes.slice(0, -1).join(' ')
  const quantidade = parseFloat(qtdStr.replace(',', '.'))

  if (isNaN(quantidade) || quantidade <= 0) {
    await msg.reply(`⚠️ Quantidade inválida: "${qtdStr}"`)
    return
  }

  // Busca alimento por nome (partial, case-insensitive)
  const alimentos = await prisma.alimento.findMany({
    where:   { nome: { contains: nomeArg, mode: 'insensitive' } },
    orderBy: { nome: 'asc' }
  })

  if (alimentos.length === 0) {
    await msg.reply(`❌ Alimento "${nomeArg}" não encontrado no cadastro.\nVerifique em /cadastro/saude`)
    return
  }

  if (alimentos.length > 1) {
    const opcoes = alimentos.slice(0, 5).map((a, i) => `${i + 1}. ${a.nome}`).join('\n')
    await msg.reply(`🔎 Vários alimentos encontrados para "${nomeArg}":\n${opcoes}\n\nSeja mais específico.`)
    return
  }

  const alimento = alimentos[0]
  const kcal     = parseFloat((alimento.calorias * quantidade / 100).toFixed(1))

  state.itens.push({ alimentoId: alimento.id, alimentoNome: alimento.nome, quantidade })

  await msg.reply(
    `✅ Adicionado: *${alimento.nome}* — ${quantidade}g → ${kcal} kcal\n` +
    `Total de itens: ${state.itens.length}\n` +
    `Envie mais ou *PRONTO* para finalizar.`
  )
}

module.exports = { iniciarRefeicao, handleRefeicaoState }
