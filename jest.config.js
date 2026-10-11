module.exports = {
  projects: [
    {
      displayName: 'unit',
      testMatch:   ['<rootDir>/tests/unit/**/*.test.js'],
      testEnvironment: 'node',
    },
    {
      displayName: 'integration',
      testMatch:   ['<rootDir>/tests/integration/**/*.test.js'],
      testEnvironment: 'node',
      setupFiles:  ['<rootDir>/tests/helpers/integrationSetup.js'],
    },
    {
      displayName: 'dom',
      testMatch:   ['<rootDir>/tests/dom/**/*.test.js'],
      testEnvironment: 'jest-environment-jsdom',
    },
  ],
  testTimeout: 15000,
}
