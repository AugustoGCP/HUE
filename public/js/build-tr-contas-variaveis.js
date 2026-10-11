/**
 * buildTrCV — constrói um <tr> de Conta Variável com dataset completo.
 * Funciona no browser (document.createElement) e em testes jsdom.
 *
 * @param {{ id, descricao, valor, data, bancoId, categoriaId,
 *           categoria: {nome}|null, banco: {nome}, status }} cv
 * @returns {HTMLTableRowElement}
 */
function escHtmlCV(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
}

function fmtBRLCV(v) {
  return Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

function fmtDataCV(iso) {
  const [y, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${y}`
}

function badgeHtmlCV(status) {
  if (status === 'PAGO')    return '<span class="badge bg-success">Pago</span>'
  if (status === 'VENCIDO') return '<span class="badge bg-danger">Vencido</span>'
  return '<span class="badge bg-warning text-dark">Pendente</span>'
}

function buildTrCV(cv) {
  const tr = document.createElement('tr')
  tr.dataset.id           = cv.id
  tr.dataset.descricao    = cv.descricao
  tr.dataset.valorRaw     = Number(cv.valor).toFixed(2)
  tr.dataset.dataIso      = new Date(cv.data).toISOString().slice(0, 10)
  tr.dataset.bancoId      = cv.bancoId
  tr.dataset.categoriaId  = cv.categoriaId || ''
  tr.dataset.categoriaNome = cv.categoria ? cv.categoria.nome : '—'
  tr.dataset.status       = cv.status

  const catNome   = cv.categoria ? escHtmlCV(cv.categoria.nome) : '—'
  const bancoNome = escHtmlCV(cv.banco.nome)
  const btnBaixa  = cv.status !== 'PAGO'
    ? `<button type="button" class="btn btn-sm btn-outline-success btn-dar-baixa" title="Dar Baixa"><i data-lucide="check-circle" style="width:14px;"></i></button>`
    : ''

  tr.innerHTML = `
    <td>${fmtDataCV(tr.dataset.dataIso)}</td>
    <td>${escHtmlCV(cv.descricao)}</td>
    <td>${catNome}</td>
    <td>${bancoNome}</td>
    <td>${fmtBRLCV(cv.valor)}</td>
    <td>${badgeHtmlCV(cv.status)}</td>
    <td>
      <div class="btn-toolbar justify-content-center gap-1" role="toolbar">
        ${btnBaixa}
        <button type="button" class="btn btn-sm btn-outline-secondary btn-visualizar" title="Visualizar"><i data-lucide="eye" style="width:14px;"></i></button>
        <button type="button" class="btn btn-sm btn-outline-secondary btn-editar" title="Editar"><i data-lucide="edit-2" style="width:14px;"></i></button>
        <button type="button" class="btn btn-sm btn-outline-danger btn-excluir" title="Excluir"><i data-lucide="trash-2" style="width:14px;"></i></button>
      </div>
    </td>`
  return tr
}

if (typeof module !== 'undefined') module.exports = { buildTrCV, escHtmlCV, badgeHtmlCV }
