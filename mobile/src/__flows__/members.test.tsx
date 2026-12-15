import { screen } from '@testing-library/react-native';
import { loginAs, pressLabel, startApp, type } from './helpers';

jest.setTimeout(120000);

/** Teilnehmende hinzufügen mit Vorschlägen (eigene Datei: die Suche läuft nach dem Test noch nach). */
describe('Teilnehmende', () => {
  it('Teilnehmer hinzufügen: Vorschläge beim Tippen', async () => {
    await startApp();
    await loginAs('lehrer');
    await pressLabel(/^Sira/);
    await pressLabel('Teilnehmende');
    await type('Name oder Benutzername', 'fa');
    // Vorschläge mit echten Konten.
    expect(await screen.findByLabelText(/^Fatima Demir, @fatima/)).toBeTruthy();
  });
});
