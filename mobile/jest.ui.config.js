/**
 * Ablauftests (README, Abschnitt 12): die ganze App mit Expo Router in Jest, gegen den
 * Vorschau-Server. Bedient wird über sichtbare Texte und Screenreader-Namen.
 */
module.exports = {
  preset: 'jest-expo',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__flows__/**/*.test.tsx'],
  moduleNameMapper: { '\\.css$': '<rootDir>/src/__flows__/styleStub.js' },
  transform: { '\\.mjs$': 'babel-jest' },
  setupFiles: ['<rootDir>/src/__flows__/setup.ts'],
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?)|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@unimodules/.*|unimodules|sentry-expo|native-base|react-native-svg|@gluestack-ui/.*|@legendapp/.*|nativewind|react-native-css-interop|lucide-react-native|@react-aria/.*|@react-stately/.*|react-aria|react-stately|tailwind-variants|@tanstack/.*)',
  ],
};
