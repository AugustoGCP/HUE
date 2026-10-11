function ajudaCmd() {
  return (
    `🤖 *Comandos disponíveis:*\n\n` +
    `💰 *Financeiro*\n` +
    `*!resumo* — Resumo financeiro geral do mês\n` +
    `*!resumo [banco]* — Resumo filtrado por banco\n` +
    `*!saldo* — Saldo atual de todos os bancos\n` +
    `*!cartoes* — Fatura e limite dos cartões de crédito\n` +
    `*!fixas* — Contas fixas do mês (vencidas, pendentes, pagas)\n` +
    `*!gasto valor descrição banco* — Registrar novo gasto variável\n` +
    `  _Ex: !gasto 45,90 Almoço Nubank_\n\n` +
    `🛒 *Mercado*\n` +
    `*!despenca* — Ver todos os itens da despença\n` +
    `*!lista* — Lista de compras (itens em falta ou com estoque baixo)\n` +
    `*!compra estabelecimento banco* — Registrar compra no mercado\n` +
    `  _Ex: !compra Mercadinho Nubank_\n\n` +
    `💪 *Saúde*\n` +
    `*!saude* — Resumo de saúde do dia (calorias, macros, treino)\n` +
    `*!peso* — Exibir última medida corporal\n` +
    `*!peso valor [gordura%]* — Registrar peso (e gordura opcional)\n` +
    `  _Ex: !peso 78,5 18,5_\n` +
    `*!evolucao* — Últimas 5 medidas corporais\n` +
    `*!meta* — Exibir meta de saúde ativa e progresso\n` +
    `*!treino descrição duração calorias* — Registrar exercício\n` +
    `  _Ex: !treino Corrida 30 350_\n` +
    `*!refeicao tipo* — Registrar refeição em casa (multi-step)\n` +
    `  _Ex: !refeicao almoco_\n` +
    `*!refeicao tipo fora banco valor* — Registrar refeição fora\n` +
    `  _Ex: !refeicao janta fora Nubank 45,90_\n\n` +
    `*!ajuda* — Esta mensagem\n\n` +
    `📅 *Alertas automáticos:*\n` +
    `• Diário às 8h — contas vencendo ou em atraso\n` +
    `• Toda segunda às 8h — itens em falta na despença\n` +
    `• Dia 1 de cada mês — resumo do mês anterior\n` +
    `• Dia 5 de cada mês — faturas dos cartões`
  )
}

module.exports = ajudaCmd
