const prisma         = require('../../lib/prisma')
const ComprasService = require('../../services/compras.service')

const fmtBRL = v => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

const fmtQtd = (qtd, unidade) => {
  const n = Number(qtd)
  const s = n % 1 === 0 ? String(n) : n.toLocaleString('pt-BR')
  return unidade ? `${s} ${unidade}` : s
}

/**
 * !compra [mercado] [banco]
 *
 * Fluxo multi-step via compraEmAndamento Map:
 *  1. !compra Mercadinho Nubank  → valida mercado+banco, inicia estado
 *  2. Mensagens seguintes: "produto qtd preco" → adiciona item ao estado
 *  3. PRONTO → mostra resumo, set pendingConfirmation (SIM/NÃO)
 *  4. SIM → ComprasService.criar() com todos os itens
 *  5. CANCELAR → limpa estado a qualquer momento
 */
async function iniciarCompra(msg, args, from, compraEmAndamento) {
  if (args.length < 2) {
    await msg.reply(
      '⚠️ Uso: *!compra* estabelecimento banco\n' +
      '_Ex: !compra Mercadinho Nubank_'
    )
    return
  }

  const bancoNome   = args[args.length - 1]
  const mercadoNome = args.slice(0, -1).join(' ')

  const [mercados, bancos] = await Promise.all([
    prisma.mercado.findMany({ orderBy: { nome: 'asc' } }),
    prisma.banco.findMany({ where: { deletadoEm: null }, orderBy: { nome: 'asc' } })
  ])

  const mercado = mercados.find(m => m.nome.toLowerCase().includes(mercadoNome.toLowerCase()))
  const banco   = bancos.find(b => b.nome.toLowerCase().includes(bancoNome.toLowerCase()))

  if (!mercado) {
    const nomes = mercados.map(m => m.nome).join(', ')
    await msg.reply(`❌ Mercado "${mercadoNome}" não encontrado.\n\nMercados disponíveis: ${nomes || 'nenhum'}`)
    return
  }

  if (!banco) {
    const nomes = bancos.map(b => b.nome).join(', ')
    await msg.reply(`❌ Banco "${bancoNome}" não encontrado.\n\nBancos disponíveis: ${nomes || 'nenhum'}`)
    return
  }

  compraEmAndamento.set(from, {
    mercadoId:   mercado.id,
    mercadoNome: mercado.nome,
    bancoId:     banco.id,
    bancoNome:   banco.nome,
    itens:       []
  })

  await msg.reply(
    `🛒 Compra em *${mercado.nome}* / *${banco.nome}*\n\n` +
    `Envie os itens no formato:\n` +
    `_produto quantidade preço_\n` +
    `Ex: _Arroz 2 8,50_\n\n` +
    `Envie *PRONTO* quando terminar ou *CANCELAR* para desistir.`
  )
}

async function handleCompraState(msg, text, from, state, pendingConfirmation, compraEmAndamento) {
  // CANCELAR — encerra o fluxo
  if (/^cancelar$/i.test(text)) {
    compraEmAndamento.delete(from)
    await msg.reply('❌ Compra cancelada.')
    return
  }

  // PRONTO — solicita confirmação final
  if (/^pronto$/i.test(text)) {
    if (state.itens.length === 0) {
      await msg.reply('⚠️ Adicione pelo menos um item antes de confirmar.')
      return
    }

    const total  = parseFloat(state.itens.reduce((s, i) => s + i.subtotal, 0).toFixed(2))
    const linhas = state.itens.map(i =>
      `  • ${i.produtoNome} ${fmtQtd(i.qtd, i.unidade)} × ${fmtBRL(i.preco)} = ${fmtBRL(i.subtotal)}`
    ).join('\n')

    const confirmMsg =
      `Confirmar compra?\n\n` +
      `🏪 ${state.mercadoNome} | 🏦 ${state.bancoNome}\n\n` +
      `${linhas}\n\n` +
      `💰 *Total: ${fmtBRL(total)}*\n\n` +
      `Responda *SIM* para confirmar ou *NÃO* para cancelar.`

    pendingConfirmation.set(from, {
      confirmar: async () => {
        compraEmAndamento.delete(from)
        await ComprasService.criar({
          mercadoId: state.mercadoId,
          bancoId:   state.bancoId,
          data:      new Date().toISOString().split('T')[0],
          itens:     state.itens.map(i => ({
            produtoId: i.produtoId,
            qtd:       i.qtd,
            preco:     i.preco
          }))
        })
        return (
          `✅ Compra registrada!\n\n` +
          `🏪 ${state.mercadoNome} | 🏦 ${state.bancoNome}\n` +
          `💰 Total: ${fmtBRL(total)}\n` +
          `📦 Despença atualizada.`
        )
      }
    })

    await msg.reply(confirmMsg)
    return
  }

  // Adicionar item: "produto qtd preco"
  const parts = text.split(/\s+/)
  if (parts.length < 3) {
    await msg.reply(
      '⚠️ Formato inválido. Use:\n_produto quantidade preço_\nEx: _Arroz 2 8,50_\n\n' +
      'Ou envie *PRONTO* para confirmar ou *CANCELAR*.'
    )
    return
  }

  const precoStr   = parts[parts.length - 1]
  const qtdStr     = parts[parts.length - 2]
  const nomeSearch = parts.slice(0, -2).join(' ')

  const qtd   = parseFloat(qtdStr.replace(',', '.'))
  const preco = parseFloat(precoStr.replace(',', '.'))

  if (isNaN(qtd) || qtd <= 0) {
    await msg.reply(`❌ Quantidade inválida: "${qtdStr}"`)
    return
  }

  if (isNaN(preco) || preco <= 0) {
    await msg.reply(`❌ Preço inválido: "${precoStr}"`)
    return
  }

  const produtos = await prisma.produto.findMany({ orderBy: { nome: 'asc' } })
  const produto  = produtos.find(p => p.nome.toLowerCase().includes(nomeSearch.toLowerCase()))

  if (!produto) {
    const primeiraLetra = nomeSearch[0] ? nomeSearch[0].toUpperCase() : ''
    const sugestoes = produtos
      .filter(p => p.nome.toUpperCase().startsWith(primeiraLetra))
      .slice(0, 5)
      .map(p => p.nome)
    const dica = sugestoes.length > 0
      ? `\n\nProdutos com "${primeiraLetra}": ${sugestoes.join(', ')}`
      : ''
    await msg.reply(`❌ Produto "${nomeSearch}" não encontrado.${dica}`)
    return
  }

  const subtotal = parseFloat((qtd * preco).toFixed(2))
  state.itens.push({
    produtoId:   produto.id,
    produtoNome: produto.nome,
    unidade:     produto.unidade,
    qtd,
    preco,
    subtotal
  })

  const total = parseFloat(state.itens.reduce((s, i) => s + i.subtotal, 0).toFixed(2))

  await msg.reply(
    `✅ *${produto.nome}* — ${fmtQtd(qtd, produto.unidade)} × ${fmtBRL(preco)} = ${fmtBRL(subtotal)}\n` +
    `_Total acumulado: ${fmtBRL(total)}_\n\n` +
    `Continue adicionando itens ou envie *PRONTO*.`
  )
}

module.exports = { iniciarCompra, handleCompraState }
