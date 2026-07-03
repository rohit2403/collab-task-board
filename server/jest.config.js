export default {
  testEnvironment: 'node',
  transform: {},
  testMatch: ['**/tests/**/*.test.js'],
  // loadEnv runs first (before app modules read process.env) to point at the test DB.
  setupFiles: ['<rootDir>/tests/loadEnv.js'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup.js'],
  testTimeout: 20000,
};
