const { AppError }              = require('../lib/errors')
const FinanceiroService         = require('../services/financeiro.service')
const ContasFixasService        = require('../services/contas-fixas.service')
const ContasVariaveisService    = require('../services/contas-variaveis.service')
const BancosService             = require('../services/bancos.service')
const CategoriasService         = require('../services/categorias.service')
const FormasPagamentoService    = require('../services/formas-pagamento.service')

async function contasBancarias(req, res) {
  try {
    const { bancos, movimentacoes } = await FinanceiroService.listarContasBancarias()
    res.render('financeiro/contas-bancarias', {
      title:  'Contas Bancárias',
      active: 'contas-bancarias',
      bancos,
      movimentacoes
    })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar contas bancárias.')
  }
}

async function lancarReceita(req, res) {
  const receitaId = parseInt(req.params.id)
  if (isNaN(receitaId)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    const resultado = await FinanceiroService.lancarReceita(receitaId, req.body)
    res.status(201).json(resultado)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao lançar receita.' })
  }
}

async function conciliarConta(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })

  const { saldoReal } = req.body
  if (saldoReal === undefined || saldoReal === null || saldoReal === '') {
    return res.status(400).json({ erro: 'Informe o saldo real.' })
  }

  try {
    const resultado = await FinanceiroService.conciliarConta(id, saldoReal)
    res.json(resultado)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

async function excluirMovimentacao(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    const resultado = await FinanceiroService.excluirMovimentacao(id)
    res.json(resultado)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno.' })
  }
}

// ─── Contas Fixas ─────────────────────────────────────────────────────────────

async function contasFixas(req, res) {
  try {
    const mes = req.query.mes || ContasFixasService.getMesAtual()
    await ContasFixasService.gerarInstanciasMes(mes)
    const [contasFixasList, bancos, categorias, formasPagamento] = await Promise.all([
      ContasFixasService.listar(mes),
      BancosService.listar(),
      CategoriasService.listar(),
      FormasPagamentoService.listar()
    ])
    const kpis = ContasFixasService.calcularKpis(contasFixasList)
    res.render('financeiro/contas-fixas', {
      title:          'Contas Fixas',
      active:         'contas-fixas',
      contasFixas:    contasFixasList,
      bancos,
      categorias,
      formasPagamento,
      mesAtual:       mes,
      kpis
    })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar contas fixas.')
  }
}

async function criarContaFixa(req, res) {
  try {
    const cf = await ContasFixasService.criar(req.body)
    res.status(201).json(cf)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao criar conta fixa.' })
  }
}

async function atualizarContaFixa(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    const cf = await ContasFixasService.atualizar(id, req.body)
    res.json(cf)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao atualizar conta fixa.' })
  }
}

async function darBaixaContaFixa(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    const cf = await ContasFixasService.darBaixa(id, req.body)
    res.json(cf)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao dar baixa.' })
  }
}

async function removerContaFixa(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    await ContasFixasService.remover(id)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao remover conta fixa.' })
  }
}

// ─── Contas Variáveis ─────────────────────────────────────────────────────────

async function contasVariaveis(req, res) {
  try {
    const [contasVariaveisList, bancos, categorias, formasPagamento] = await Promise.all([
      ContasVariaveisService.listar(),
      BancosService.listar(),
      CategoriasService.listar(),
      FormasPagamentoService.listar()
    ])
    const kpis = ContasVariaveisService.calcularKpis(contasVariaveisList)
    res.render('financeiro/contas-variaveis', {
      title:           'Contas Variáveis',
      active:          'contas-variaveis',
      contasVariaveis: contasVariaveisList,
      bancos,
      categorias,
      formasPagamento,
      kpis
    })
  } catch (e) {
    console.error(e)
    res.status(500).send('Erro ao carregar contas variáveis.')
  }
}

async function criarContaVariavel(req, res) {
  try {
    const cv = await ContasVariaveisService.criar(req.body)
    res.status(201).json(cv)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao criar conta variável.' })
  }
}

async function atualizarContaVariavel(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    const cv = await ContasVariaveisService.atualizar(id, req.body)
    res.json(cv)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao atualizar conta variável.' })
  }
}

async function removerContaVariavel(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    await ContasVariaveisService.remover(id)
    res.json({ ok: true })
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao remover conta variável.' })
  }
}

async function darBaixaContaVariavel(req, res) {
  const id = parseInt(req.params.id)
  if (isNaN(id)) return res.status(400).json({ erro: 'ID inválido.' })

  try {
    const cv = await ContasVariaveisService.darBaixa(id, req.body)
    res.json(cv)
  } catch (e) {
    if (e instanceof AppError) return res.status(e.statusCode).json({ erro: e.message })
    console.error(e)
    res.status(500).json({ erro: 'Erro interno ao dar baixa.' })
  }
}

module.exports = {
  contasBancarias, lancarReceita, excluirMovimentacao, conciliarConta,
  contasFixas, criarContaFixa, atualizarContaFixa, removerContaFixa, darBaixaContaFixa,
  contasVariaveis, criarContaVariavel, atualizarContaVariavel, removerContaVariavel, darBaixaContaVariavel
}
