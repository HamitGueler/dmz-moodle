// NativeWind (Tailwind-Klassen für gluestack-ui) und Reanimated/Worklets (README, Abschnitt 12).
module.exports = function (api) {
  api.cache(true);
  return {
    presets: [['babel-preset-expo', { jsxImportSource: 'nativewind' }], 'nativewind/babel'],
    plugins: ['react-native-worklets/plugin'],
  };
};
