/**
 * Testes de integração — Enforcement CSRF em 3 rotas financeiras (M4)
 *
 * As rotas abaixo devem passar a exigir token CSRF:
 *   - POST   /financeiro/api/receitas/:id/lancar
 *   - DELETE /financeiro/api/movimentacoes/:id
 *   - PUT    /financeiro/api/contas-bancarias/:id/conciliar
 *
 * O harness createTestApp auto-injeta um CSRF VÁLIDO quando o teste não envia
 * um próprio. Para testar a REJEIÇÃO, enviamos um token inválido explícito
 * (x-csrf-token: 'token-invalido'), o que impede a auto-injeção e força o 403.
 *
 * O csrfMiddleware rejeita ANTES do controller → não requer banco de dados.
 */

const request = require('supertest')
const { createTestApp } = require('../../harness/app')

let app
beforeAll(() => {
  app = createTestApp([['/financeiro', require('../../../routes/financeiro')]])
})

describe('POST /financeiro/api/receitas/:id/lancar — CSRF', () => {
  test('403 — token CSRF inválido', async () => {
    const res = await request(app)
      .post('/financeiro/api/receitas/1/lancar')
      .set('x-csrf-token', 'token-invalido')
      .send({})

    expect(res.status).toBe(403)
  })
})

describe('DELETE /financeiro/api/movimentacoes/:id — CSRF', () => {
  test('403 — token CSRF inválido', async () => {
    const res = await request(app)
      .delete('/financeiro/api/movimentacoes/1')
      .set('x-csrf-token', 'token-invalido')

    expect(res.status).toBe(403)
  })
})

describe('PUT /financeiro/api/contas-bancarias/:id/conciliar — CSRF', () => {
  test('403 — token CSRF inválido', async () => {
    const res = await request(app)
      .put('/financeiro/api/contas-bancarias/1/conciliar')
      .set('x-csrf-token', 'token-invalido')
      .send({ saldoReal: 1 })

    expect(res.status).toBe(403)
  })
})
