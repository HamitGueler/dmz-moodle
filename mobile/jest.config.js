/**
 * Unit-Tests für Fachlogik und Datenschicht (src/domain, src/data) ohne React Native:
 * schnell, mit ts-jest in Node. Coverage (`npm test -- --coverage`) für den CI-Bericht.
 */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: '<rootDir>/tsconfig.jest.json' }],
  },
  collectCoverageFrom: ['src/domain/**/*.ts', 'src/data/**/*.ts', '!src/data/secureStorage.ts', '!**/__tests__/**'],
  coverageReporters: ['text-summary', 'json-summary', 'lcov'],
};
