const MedidasService   = require('./saude-medidas.service')
const MetasService     = require('./saude-metas.service')
const RefeicoesService = require('./saude-refeicoes.service')
const ExerciciosService = require('./saude-exercicios.service')

// Retorna um resumo do dia para o dashboard e para o comando !saude
async function resumoDia(data) {
  const dateStr = data || new Date().toISOString().slice(0, 10)

  const [ultimaMedida, metaAtiva, refeicoes, exercicios] = await Promise.all([
    MedidasService.ultima(),
    MetasService.getAtiva(),
    RefeicoesService.listarDia(dateStr),
    ExerciciosService.listarDia(dateStr)
  ])

  const nutrientes   = RefeicoesService.calcNutrientesDia(refeicoes)
  const caloriasGastas = ExerciciosService.calcGastoDia(exercicios)

  const balanco = metaAtiva?.caloriasAlvo != null
    ? {
        alvo:         metaAtiva.caloriasAlvo,
        consumidas:   nutrientes.calorias,
        gastas:       caloriasGastas,
        liquido:      parseFloat((nutrientes.calorias - caloriasGastas).toFixed(2)),
        saldo:        parseFloat((metaAtiva.caloriasAlvo - nutrientes.calorias + caloriasGastas).toFixed(2))
      }
    : {
        alvo:         null,
        consumidas:   nutrientes.calorias,
        gastas:       caloriasGastas,
        liquido:      parseFloat((nutrientes.calorias - caloriasGastas).toFixed(2)),
        saldo:        null
      }

  return {
    data:          dateStr,
    ultimaMedida,
    metaAtiva,
    refeicoes,
    exercicios,
    nutrientes,
    caloriasGastas,
    balanco
  }
}

module.exports = { resumoDia }
