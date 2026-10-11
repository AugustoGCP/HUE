/* globals Chart:false, feather:false, lucide:false, $:false */

(() => {
  'use strict'

  feather.replace({ 'aria-hidden': 'true' })
  lucide.createIcons()

  // Initialize DataTables (only initializes tables present on the current page)
  $(document).ready(function () {
    const commonConfig = {
      language: { url: 'https://cdn.datatables.net/plug-ins/1.13.4/i18n/pt-BR.json' },
      pageLength: 5,
      lengthMenu: [5, 10, 25, 50],
      responsive: true,
      retrieve: true,
      ordering: false
    }

    $('#tableContasFixas').DataTable(commonConfig)
    $('#tableContasVariaveis').DataTable(commonConfig)
    $('#tableMercados').DataTable(commonConfig)
    $('#tableProdutos').DataTable(commonConfig)
    $('#tableDespenca').DataTable(commonConfig)
    $('#tableCompras').DataTable(commonConfig)
    $('#tableVariacaoPrecos').DataTable(commonConfig)
    $('#tableMovimentacoes').DataTable(commonConfig)

    $('button[data-bs-toggle="tab"]').on('shown.bs.tab', function () {
      $($.fn.dataTable.tables(true)).DataTable().columns.adjust()
    })
  })

  // --- GRAPHS ---

  // Dashboard main graph
  const ctxMain = document.getElementById('myChart')
  if (ctxMain) {
    new Chart(ctxMain, {
      type: 'line',
      data: {
        labels: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
        datasets: [{
          data: [15339, 21345, 18483, 24003, 23489, 24092, 12034],
          lineTension: 0,
          backgroundColor: 'transparent',
          borderColor: '#007bff',
          borderWidth: 4,
          pointBackgroundColor: '#007bff'
        }]
      },
      options: {
        scales: { yAxes: [{ ticks: { beginAtZero: false } }] },
        legend: { display: false }
      }
    })
  }

  // Mercado duration graph
  const ctxMercado = document.getElementById('chartDuracaoProduto')
  if (ctxMercado) {
    const dataMock = {
      arroz:  [15, 18, 20, 16, 22, 18],
      feijao: [10, 12, 11, 14, 10, 12],
      leite:  [3,  4,  3,  5,  4,  3]
    }

    const chartMercado = new Chart(ctxMercado, {
      type: 'line',
      data: {
        labels: ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun'],
        datasets: [{
          label: 'Dias de Duração',
          data: dataMock.arroz,
          borderColor: '#2470dc',
          backgroundColor: 'rgba(36, 112, 220, 0.1)',
          fill: true,
          tension: 0.4
        }]
      },
      options: {
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, title: { display: true, text: 'Dias' } }
        }
      }
    })

    document.getElementById('selectProdutoDura').addEventListener('change', function () {
      chartMercado.data.datasets[0].data = dataMock[this.value]
      chartMercado.update()
    })
  }
})()
