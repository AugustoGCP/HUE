/**
 * Cálculo puro dos KPIs de Contas Variáveis.
 * Funciona em Node.js (testes) e no browser (EJS via <script src>).
 *
 * @param {Array<{dataIso: string, valorRaw: string, categoriaNome: string}>} rows
 * @param {Date} [agora]
 * @returns {{ totalMes: number, mediaDiaria: number, lancamentos: number,
 *             maiorCat: string, catEntries: [string, number][] }}
 */
function calcularKPIsCV(rows, agora) {
  agora = agora || new Date()
  const mesAtual = agora.getMonth()
  const anoAtual = agora.getFullYear()

  const thisMes = rows.filter(row => {
    const iso = row.dataIso
    if (!iso) return false
    const [y, m] = iso.split('-')
    return parseInt(m, 10) - 1 === mesAtual && parseInt(y, 10) === anoAtual
  })

  const totalMes    = thisMes.reduce((s, row) => s + parseFloat(row.valorRaw || 0), 0)
  const diasNoMes   = new Date(anoAtual, mesAtual + 1, 0).getDate()
  const mediaDiaria = diasNoMes > 0 ? totalMes / diasNoMes : 0

  const catMap = {}
  thisMes.forEach(row => {
    const cat = row.categoriaNome || '—'
    catMap[cat] = (catMap[cat] || 0) + parseFloat(row.valorRaw || 0)
  })
  const catEntries = Object.entries(catMap).sort((a, b) => b[1] - a[1])
  const maiorCat   = catEntries.length > 0 ? catEntries[0][0] : '—'

  return { totalMes, mediaDiaria, lancamentos: thisMes.length, maiorCat, catEntries }
}

if (typeof module !== 'undefined') module.exports = { calcularKPIsCV }
