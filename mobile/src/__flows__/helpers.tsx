import AsyncStorage from '@react-native-async-storage/async-storage';
import { configure, fireEvent, screen, userEvent, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { PREVIEW_PASSWORD, resetPreview } from '../data/preview/server';

/**
 * Startet die echte App (alle Routen aus src/app) wie auf dem Gerät, mit frischem
 * Vorschau-Datenbestand. Bedient wird nur über sichtbare Texte und Screenreader-Namen.
 */
export async function startApp(initialUrl = '/') {
  await AsyncStorage.clear();
  (jest.requireMock('expo-secure-store') as { __reset: () => void }).__reset();
  resetPreview();
  // RNTL 14 rendert asynchron; renderRouter reicht das Promise durch.
  await renderRouter('./src/app', { initialUrl });
  await screen.findByText('Willkommen zurück', {}, { timeout: 10000 });
}

// Auf langsamen CI-Runnern braucht der erste Bildschirm länger als die Standard-Sekunde.
configure({ asyncUtilTimeout: 10000 });

// userEvent statt fireEvent: löst die echten Responder-Ereignisse aus, wie ein Finger.
const user = userEvent.setup();

export async function press(text: string | RegExp) {
  await user.press(await screen.findByText(text));
}

export async function pressLabel(label: string | RegExp, index = 0) {
  const all = await screen.findAllByLabelText(label);
  await user.press(all[index]!);
}

export async function type(label: string | RegExp, value: string) {
  fireEvent.changeText(await screen.findByLabelText(label), value);
}

export async function loginAs(username: string) {
  await type('Benutzername', username);
  await type('Passwort', PREVIEW_PASSWORD);
  await pressLabel('Anmelden');
  await waitFor(() => expect(screen.queryByText('Willkommen zurück')).toBeNull(), { timeout: 10000 });
}

/** Letzten passenden Knopf drücken (z. B. Bestätigen im Dialog, der über der Seite liegt). */
export async function pressLast(text: string) {
  const all = await screen.findAllByText(text);
  await user.press(all[all.length - 1]!);
}
