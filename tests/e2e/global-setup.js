/**
 * Executa uma vez antes de todos os testes E2E.
 * Faz login e salva o estado de autenticação (cookie de sessão) em auth.json,
 * que é reutilizado por todos os testes via storageState no playwright.config.js.
 */
const { chromium } = require('@playwright/test')
const path         = require('path')

module.exports = async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ baseURL: 'http://localhost:3001' })
  const page    = await context.newPage()

  await page.goto('/login')
  await page.fill('#email', 'augusto.gcp@tutamail.com')
  await page.fill('#senha', '***SENHA-REMOVIDA***')
  await page.click('button[type="submit"]')
  await page.waitForURL('**/dashboard')

  await context.storageState({ path: path.join(__dirname, 'auth.json') })
  await browser.close()
}
