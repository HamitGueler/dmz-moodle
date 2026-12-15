/**
 * Ersatz nur für Geräte-Schnittstellen, die es in Jest nicht gibt. App-Logik, Navigation und
 * Bildschirme laufen unverändert; als Server dient der Vorschau-Server.
 */
/* eslint-disable @typescript-eslint/no-require-imports -- jest.mock-Fabriken laufen vor den Imports. */
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('react-native-safe-area-context', () => require('react-native-safe-area-context/jest/mock').default);

// Tailwind-Klassen werden in Jest nicht kompiliert; Hell/Dunkel ist hier nicht Gegenstand der Tests.
jest.mock('nativewind', () => {
  const actual = jest.requireActual('nativewind');
  return { ...actual, useColorScheme: () => ({ colorScheme: 'light', setColorScheme: () => {}, toggleColorScheme: () => {} }) };
});

// Schlüsselbund im Speicher.
jest.mock('expo-secure-store', () => {
  const store = new Map<string, string>();
  return {
    getItemAsync: async (k: string) => store.get(k) ?? null,
    setItemAsync: async (k: string, v: string) => void store.set(k, v),
    deleteItemAsync: async (k: string) => void store.delete(k),
    __reset: () => store.clear(),
  };
});
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-splash-screen', () => ({ preventAutoHideAsync: async () => true, hideAsync: async () => true }));

