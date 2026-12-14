import { screen, waitFor } from '@testing-library/react-native';
import { loginAs, press, pressLabel, pressLast, startApp, type } from './helpers';

// Erster Bildschirm braucht auf CI-Runnern länger.
jest.setTimeout(120000);

/** Quizze aus Sicht von Schüler·in und Lehrkraft, wie auf dem Gerät bedient. */
describe('Quizze', () => {
  it('Schüler·in beantwortet ein Quiz und sieht „Erfolgreich abgegeben“ mit Lösungen', async () => {
    await startApp();
    await loginAs('schueler');
    await pressLabel(/^Tajwid für Anfänger/);
    await pressLabel(/^Quiz Wiederholung: Makharidsch/);
    await screen.findByText('Wie viele Hauptbereiche der Artikulation gibt es?');
    // Vor der Abgabe keine Lösungen.
    expect(screen.queryByText('Richtig')).toBeNull();

    await pressLabel('Fünf');
    await pressLabel('Der Rachen (al-Halq)');
    await pressLabel('Die Lippen (asch-Schafatan)');
    await pressLabel(/^Wahr$/);
    await type('Deine Antwort', 'Damit die Bedeutung nicht verfälscht wird.');
    await pressLabel('Abgeben');
    await screen.findByText('Quiz abgeben?');
    await pressLast('Abgeben');

    expect(await screen.findByText('Erfolgreich abgegeben')).toBeTruthy();
    expect(screen.getByText(/Vorläufig 5 von 8 Punkten/)).toBeTruthy();
    expect(screen.getAllByText('Richtig').length).toBeGreaterThan(0);
    expect(screen.getByText('Wird noch bewertet')).toBeTruthy();
    expect(screen.queryByLabelText('Abgeben')).toBeNull();
  });

  it('Lehrkraft bewertet die Textaufgabe einer Abgabe', async () => {
    await startApp();
    await loginAs('lehrer');
    await pressLabel(/^Tajwid für Anfänger/);
    await pressLabel(/^Quiz Wiederholung: Makharidsch/);
    await screen.findByText('Ansicht der Kursleitung');
    await pressLabel('Abgaben und Bewertung');
    await screen.findByText(/davon 1 zu bewerten/);
    // Nach Kreis gruppiert: offene Bewertung aufgeklappt, der erledigte Kreis zugeklappt.
    expect(screen.getByLabelText(/^Brüderkreis, 1 Abgabe, 1 zu bewerten, zuklappen/)).toBeTruthy();
    expect(screen.queryByText('Fatima Demir')).toBeNull();
    await pressLabel(/^Schwesternkreis, 1 Abgabe, aufklappen/);
    expect(await screen.findByText('Fatima Demir')).toBeTruthy();
    expect(screen.getByText('7/8')).toBeTruthy();
    await type(/^Punkte für Bilal Kaya, Frage 4/, '3');
    await pressLabel('Bewertung speichern');
    await waitFor(() => expect(screen.getByText(/alle bewertet/)).toBeTruthy());
    expect(screen.getByText('6/8')).toBeTruthy();
  });

  it('Lehrkraft legt ein Quiz an; leere Antwort wird erklärt', async () => {
    await startApp();
    await loginAs('lehrer');
    await pressLabel(/^Sira/);
    await pressLabel('Quiz hinzufügen', 0);
    await type('Titel', 'Kurztest Sira');
    await type('Frage 1', 'In welcher Stadt wurde der Prophet ﷺ geboren?');
    await type('Antwort 1', 'Mekka');
    await pressLabel('Quiz anlegen');
    expect(await screen.findByText('Frage 1: Bitte alle Antwortoptionen ausfüllen.')).toBeTruthy();

    await type('Antwort 2', 'Medina');
    await pressLabel('Quiz anlegen');
    await screen.findByText('Ansicht der Kursleitung');
    expect(screen.getByText('Keine Frist')).toBeTruthy();
    expect(screen.getByText('In welcher Stadt wurde der Prophet ﷺ geboren?')).toBeTruthy();
  });

  it('Lehrkraft wählt eine Bannerfarbe', async () => {
    await startApp();
    await loginAs('lehrer');
    await pressLabel(/^Sira/);
    await pressLabel('Bearbeiten');
    await pressLabel('Petrol');
    expect(await screen.findByText('Farbe Petrol gewählt')).toBeTruthy();
  });

  it('Admin sieht das Fehlerprotokoll', async () => {
    await startApp();
    await loginAs('admin');
    await pressLabel('Verwaltung');
    await press(/^Fehlerprotokoll$/);
    expect(await screen.findByText('Keine Fehler gemeldet')).toBeTruthy();
  });
});

