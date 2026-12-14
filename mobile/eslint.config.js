// ESLint (README, Abschnitt 12): Expo-Standardregeln plus strengere Regeln für Hooks.
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist*/*', 'node_modules/*', 'coverage/*', 'android/*', 'ios/*', 'src/components/ui/*', 'e2e-report/*', 'test-results/*'],
  },
  {
    rules: {
      'react-hooks/exhaustive-deps': 'error',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
    },
  },
]);
