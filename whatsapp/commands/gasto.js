const prisma                 = require('../../lib/prisma')
const ContasVariaveisService = require('../../services/contas-variaveis.service')

const fmtBRL = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

/**
 * Comando !gasto valor descrição banco
 *
 * Fluxo:
 *  1. Parse do comando
 *  2. Busca banco por nome (match parcial, case-insensitive)
 *  3. Armazena confirmação pendente no Map
 *  4. Aguarda resposta SIM (tratado em commands/index.js)
 *  5. Ao confirmar: cria ContaVariavel + dá baixa (DEBITO no banco)
 */
async function gastoCmd(msg, args, from, pendingConfirmation) {
  if (args.length < 3) {
    await msg.reply(
      '⚠️ Uso: *!gasto* valor descrição banco\n' +
      '_Ex: !gasto 45,90 Almoço Nubank_'
    )
    return
  }

  const valorStr  = args[0]
  const bancoNome = args[args.length - 1]
  const descricao = args.slice(1, -1).join(' ')

  const valor = parseFloat(valorStr.replace(',', '.'))
  if (isNaN(valor) || valor <= 0) {
    await msg.reply('❌ Valor inválido.\nUso: !gasto 45,90 Descrição Banco')
    return
  }

  if (!descricao.trim()) {
    await msg.reply('❌ Descrição obrigatória.\nUso: !gasto 45,90 Descrição Banco')
    return
  }

  const bancos = await prisma.banco.findMany({ where: { deletadoEm: null }, orderBy: { nome: 'asc' } })
  const banco  = bancos.find(b => b.nome.toLowerCase().includes(bancoNome.toLowerCase()))

  if (!banco) {
    const nomes = bancos.map(b => b.nome).join(', ')
    await msg.reply(`❌ Banco "${bancoNome}" não encontrado.\n\nBancos disponíveis: ${nomes || 'nenhum'}`)
    return
  }

  const confirmMsg =
    `Confirmar novo gasto?\n\n` +
    `📝 ${descricao}\n` +
    `💰 ${fmtBRL(valor)}\n` +
    `🏦 ${banco.nome}\n\n` +
    `Responda *SIM* para confirmar ou *NÃO* para cancelar.`

  pendingConfirmation.set(from, {
    confirmar: async () => {
      const cv = await ContasVariaveisService.criar({
        descricao: descricao.trim(),
        valor,
        data:    new Date(),
        bancoId: banco.id
      })
      await ContasVariaveisService.darBaixa(cv.id)
      return (
        `✅ Gasto registrado!\n\n` +
        `📝 ${descricao}\n` +
        `💰 ${fmtBRL(valor)}\n` +
        `🏦 ${banco.nome}`
      )
    }
  })

  await msg.reply(confirmMsg)
}

module.exports = gastoCmd
