const { defineConfig } = require('@playwright/test')

module.exports = defineConfig({
  testDir:         './tests/e2e',
  timeout:         30000,
  retries:         0,
  workers:         1,
  reporter:        [['list']],
  globalSetup:     require.resolve('./tests/e2e/global-setup.js'),
  use: {
    baseURL:      'http://localhost:3001',
    headless:     true,
    locale:       'pt-BR',
    storageState: 'tests/e2e/auth.json',
  },
  webServer: {
    command:             'node --env-file=.env.homolog app.js',
    url:                 'http://localhost:3001',
    reuseExistingServer: true,
    timeout:             15000,
  },
})
