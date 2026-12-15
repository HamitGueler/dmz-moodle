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

  it('Schüler·in löst Lückentext und Kurzantwort und sieht danach die Lösungen', async () => {
    await startApp();
    await loginAs('schueler');
    await pressLabel(/^Tajwid für Anfänger/);
    await pressLabel(/^Quiz Mischtest/);
    await screen.findByText(/Der Mundraum heißt auf Arabisch/);
    // Lösungen stehen nicht im Formular.
    expect(screen.queryByText(/Dschauf/)).toBeNull();

    await type('Lücke 1', 'dschauf');
    await type('Lücke 2', 'Halq');
    await type('Deine Antwort', 'Tajwid');
    await pressLabel('Abgeben');
    await screen.findByText('Quiz abgeben?');
    await pressLast('Abgeben');

    expect(await screen.findByText('Erfolgreich abgegeben')).toBeTruthy();
    expect(screen.getByText('Richtig: Dschauf oder Jawf')).toBeTruthy();
    expect(screen.getByText('Tajwid · Tadschwid')).toBeTruthy();
    expect(screen.getByText('Musterlösung')).toBeTruthy();
  });

  it('Schüler·in startet den Abschlusstest, versucht es ein zweites Mal und sieht erst danach die Lösungen', async () => {
    await startApp();
    await loginAs('schueler');
    await pressLabel(/^Tajwid für Anfänger/);
    await pressLabel(/^Quiz Abschlusstest/);
    // Mit Zeitlimit zeigt das Quiz zuerst „Test starten“, noch keine Fragen.
    await screen.findByText('Bereit für den Test?');
    expect(screen.queryByText('Abgeben')).toBeNull();
    await pressLabel('Test starten');
    await screen.findByText(/Noch \d+:\d\d Minuten/);
    await pressLabel('Abgeben');
    await screen.findByText('Quiz abgeben?');
    await pressLast('Abgeben');

    // Erster Versuch leer: nicht bestanden, Lösungen bleiben verborgen, ein weiterer Versuch ist möglich.
    expect(await screen.findByText('Nicht bestanden')).toBeTruthy();
    expect(screen.getByText(/Die Lösungen siehst du nach deinem letzten Versuch/)).toBeTruthy();
    expect(screen.queryByText('Richtig')).toBeNull();
    expect(screen.getByText('Versuch 2 von 2')).toBeTruthy();
    await pressLabel('Erneut versuchen');
    await screen.findByText(/Noch \d+:\d\d Minuten/);
  });

  it('Lehrkraft legt einen Lückentext mit Lösungen an', async () => {
    await startApp();
    await loginAs('lehrer');
    await pressLabel(/^Sira/);
    await pressLabel('Quiz hinzufügen', 0);
    await type('Titel', 'Lückentest');
    await type('Frage 1', 'Der Prophet ﷺ wurde in ___ geboren und starb in ___.');
    await pressLabel(/Fragetyp von Frage 1/);
    await press('Lückentext');
    await screen.findByLabelText('Lösung für Lücke 2');
    await type('Lösung für Lücke 1', 'Mekka');
    await type('Lösung für Lücke 2', 'Medina');
    await pressLabel('Quiz anlegen');
    await screen.findByText('Ansicht der Kursleitung');
    expect(screen.getByText('Mekka')).toBeTruthy();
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

