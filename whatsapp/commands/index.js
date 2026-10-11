const SistemaService  = require('../../services/sistema.service')
const WhatsappClient  = require('../client')
const resumoCmd  = require('./resumo')
const cartoesCmd = require('./cartoes')
const fixasCmd   = require('./fixas')
const saldoCmd   = require('./saldo')
const gastoCmd   = require('./gasto')
const ajudaCmd   = require('./ajuda')
const { despencaCmd, listaCmd }                = require('./despenca')
const { iniciarCompra, handleCompraState }     = require('./compra')
const { saudeCmd, pesoCmd, evolucaoCmd, metaCmd, treinoCmd } = require('./saude')
const { iniciarRefeicao, handleRefeicaoState } = require('./refeicao-wa')

// Estado de confirmação pendente por número autorizado
const pendingConfirmation = new Map()
// Estado de compra em andamento (fluxo multi-step)
const compraEmAndamento = new Map()
// Estado de refeição em andamento (fluxo multi-step)
const refeicaoEmAndamento = new Map()

/**
 * Envolve msg.reply() para que toda resposta do bot tenha seu ID registrado
 * no client. Isso evita que message_create reprocesse a própria resposta
 * no cenário de self-chat (mesmo número como bot e usuário autorizado).
 */
function wrapReply(msg) {
  // Em testes o msg.reply é um jest.fn() — não substituir para não quebrar as asserções
  if (process.env.NODE_ENV === 'test') return
  const orig = msg.reply.bind(msg)
  msg.reply = async (text) => {
    const sent = await orig(text)
    WhatsappClient.trackBotMessage(sent?.id?._serialized)
    return sent
  }
}

async function handleMessage(msg) {
  try {
    console.log(`[WhatsApp] msg recebida — from: ${msg.from}, body: "${msg.body}", fromMe: ${msg.fromMe}`)

    // Verifica se o bot está configurado e ativo
    const numero = await SistemaService.getNumeroAutorizado()
    if (!numero) {
      console.log('[WhatsApp] Número autorizado não configurado — ignorando.')
      return
    }

    const ativo = await SistemaService.isAtivo()
    if (!ativo) {
      console.log('[WhatsApp] Bot desativado — ignorando.')
      return
    }

    // Aceita mensagens apenas do número autorizado
    const from = msg.from.replace('@c.us', '')
    if (from !== numero) {
      console.log(`[WhatsApp] Número não autorizado — from: ${from}, autorizado: ${numero}`)
      return
    }

    // Intercepta msg.reply para rastrear IDs enviados (evita loop no self-chat)
    wrapReply(msg)

    const text = (msg.body || '').trim()

    // Verifica se há uma confirmação pendente (SIM/NÃO)
    const pending = pendingConfirmation.get(from)
    if (pending) {
      if (/^sim$/i.test(text)) {
        pendingConfirmation.delete(from)
        const resposta = await pending.confirmar()
        await msg.reply(resposta)
      } else if (/^n[aã]o?$/i.test(text)) {
        pendingConfirmation.delete(from)
        await msg.reply('❌ Operação cancelada.')
      } else {
        await msg.reply('Responda *SIM* para confirmar ou *NÃO* para cancelar.')
      }
      return
    }

    // Verifica se há uma compra em andamento (fluxo multi-step)
    const compraState = compraEmAndamento.get(from)
    if (compraState) {
      return handleCompraState(msg, text, from, compraState, pendingConfirmation, compraEmAndamento)
    }

    // Verifica se há uma refeição em andamento (fluxo multi-step)
    const refeicaoState = refeicaoEmAndamento.get(from)
    if (refeicaoState) {
      const resultado = await handleRefeicaoState(msg, text, from, refeicaoState, refeicaoEmAndamento)
      // Se retornou um objeto com confirmar, registra como pendingConfirmation
      if (resultado && typeof resultado.confirmar === 'function') {
        pendingConfirmation.set(from, resultado)
      }
      return
    }

    // Ignora mensagens que não são comandos
    if (!text.startsWith('!')) return

    const parts = text.split(/\s+/)
    const cmd   = parts[0].toLowerCase()
    const args  = parts.slice(1)

    switch (cmd) {
      case '!resumo':
        return msg.reply(await resumoCmd(args))
      case '!saldo':
        return msg.reply(await saldoCmd())
      case '!cartoes':
        return msg.reply(await cartoesCmd())
      case '!fixas':
        return msg.reply(await fixasCmd())
      case '!gasto':
        return gastoCmd(msg, args, from, pendingConfirmation)
      case '!despenca':
        return msg.reply(await despencaCmd())
      case '!lista':
        return msg.reply(await listaCmd())
      case '!compra':
        return iniciarCompra(msg, args, from, compraEmAndamento)
      case '!saude':
        return msg.reply(await saudeCmd())
      case '!peso':
        return msg.reply(await pesoCmd(args))
      case '!evolucao':
      case '!evolução':
        return msg.reply(await evolucaoCmd())
      case '!meta':
        return msg.reply(await metaCmd())
      case '!treino':
        return msg.reply(await treinoCmd(args))
      case '!refeicao':
      case '!refeição':
        return iniciarRefeicao(msg, args, from, refeicaoEmAndamento)
      case '!ajuda':
        return msg.reply(ajudaCmd())
      default:
        await msg.reply('Comando desconhecido. Digite *!ajuda* para ver os comandos disponíveis.')
    }
  } catch (e) {
    console.error('[WhatsApp] Erro ao processar mensagem:', e)
    try { await msg.reply('⚠️ Ocorreu um erro interno. Tente novamente.') } catch { /* silencioso */ }
  }
}

module.exports = { handleMessage, pendingConfirmation, compraEmAndamento, refeicaoEmAndamento }
