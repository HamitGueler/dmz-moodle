import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { setPreviewLatency } from '../data/preview/server';
import { loginAs, press, pressLabel, pressLast, startApp, type } from './helpers';

// Großzügig: der erste Ablauf übersetzt beim Laden der Routen noch viele Module (langsame CI-Runner).
jest.setTimeout(120000);

describe('Kurse als Lehrkraft und Schüler·in', () => {
  it('Lehrkraft legt einen Kurs an, ergänzt einen Abschnitt und veröffentlicht ihn', async () => {
    await startApp();
    await loginAs('lehrer');
    await screen.findByText(/, Ustadh Yusuf$/);

    await pressLabel('Neuer Kurs');
    await screen.findByText(/starten als Entwurf/);
    await type('Kurstitel', 'Fiqh der Reinheit');
    await type('Beschreibung', 'Wudu, Ghusl und Tayammum');
    await pressLabel('Kurs anlegen');

    await screen.findAllByText('Fiqh der Reinheit');
    expect(await screen.findByText('Entwurf: nur für die Kursleitung sichtbar.')).toBeTruthy();
    expect(screen.getByText('Allgemeines')).toBeTruthy();

    await pressLabel('Abschnitt hinzufügen');
    await type('Titel des Abschnitts', 'Woche 1: Wudu');
    await pressLabel('Speichern');
    await screen.findByText('Woche 1: Wudu');

    await pressLabel('Veröffentlichen');
    await screen.findByText('Kurs veröffentlichen?');
    await pressLast('Veröffentlichen');
    await waitFor(() => expect(screen.queryByText('Entwurf: nur für die Kursleitung sichtbar.')).toBeNull());
    expect(screen.getAllByText('Veröffentlicht').length).toBeGreaterThan(0);
  });

  it('Ungültiger Titel zeigt sofort eine verständliche Meldung', async () => {
    await startApp();
    await loginAs('lehrer');
    await pressLabel('Neuer Kurs');
    await type('Kurstitel', 'A');
    await pressLabel('Kurs anlegen');
    expect(await screen.findByText('Der Kurstitel braucht mindestens 3 Zeichen.')).toBeTruthy();
  });

  it('Schüler·in tritt per Kursschlüssel bei und sieht nur die Kursleitung', async () => {
    await startApp();
    await loginAs('schueler');
    await screen.findAllByText('Tajwid für Anfänger');
    // Startseite = Kursübersicht mit den Reitern „Mein Kreis“ und „Weitere Kurse“; „für alle“ gibt es nicht mehr.
    expect(await screen.findByLabelText(/^Mein Kreis \(\d+\)$/)).toBeTruthy();
    expect(screen.getByLabelText(/^Weitere Kurse \(\d+\)$/)).toBeTruthy();
    expect(screen.queryByText('Für alle')).toBeNull();
    expect(screen.getAllByText('Die Krone der Braut').length).toBeGreaterThan(0);
    expect(screen.queryByText('Usul al-Fiqh')).toBeNull();
    expect(screen.queryByLabelText('Neuer Kurs')).toBeNull();
    expect(screen.queryByLabelText('Verwaltung')).toBeNull();

    await pressLabel('Kurs beitreten');
    await type('Kursschlüssel', 'falsch12');
    await pressLabel('Beitreten');
    expect(await screen.findByText(/keinen offenen Kurs/)).toBeTruthy();

    // Sira ist veröffentlicht und Amina noch nicht eingeschrieben; Klein- und Bindestrich werden normalisiert.
    await type('Kursschlüssel', 's1ra-7mka');
    await pressLabel('Beitreten');
    await screen.findAllByText(/Sira/);
    await press(/^Teilnehmende$/);
    await screen.findByText('Aus Datenschutzgründen siehst du nur die Kursleitung.');
    expect(screen.getAllByText(/Ustadh Yusuf/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/Amina/)).toBeNull();
  });

  it('Admin sieht die Verwaltung mit Kreisen und Konten, Schüler·innen nicht', async () => {
    await startApp();
    await loginAs('admin');
    await pressLabel('Verwaltung');
    // Am Handy zuerst die Kreisliste mit offenen Bestätigungen.
    expect((await screen.findAllByText(/^1 warten$/)).length).toBeGreaterThan(0);
    await press(/^Konten$/);
    await screen.findByText('Gemeinschaftscode');
    expect(await screen.findByText('1234')).toBeTruthy();

    // Kreis öffnen, Wartende bestätigen: Mariam hat den Schwesternkreis bei der Registrierung gewählt.
    await press(/^Kreise$/);
    await pressLabel(/^Schwesternkreis, /);
    await screen.findByText(/Wartet auf Bestätigung \(1\)/);
    expect(screen.getByText('Mariam Ahmadi')).toBeTruthy();
    await pressLabel('Bestätigen');
    await screen.findByText('Mariam Ahmadi bestätigt');
    await waitFor(() => expect(screen.queryByText(/Wartet auf Bestätigung/)).toBeNull());
  });

  it('Lehrkraft hat dieselbe Kreis-Verwaltung, aber ohne Konten, Fehlerprotokoll und neue Kreise', async () => {
    await startApp();
    await loginAs('lehrer');
    await pressLabel('Verwaltung');
    expect((await screen.findAllByText(/^1 warten$/)).length).toBeGreaterThan(0);
    expect(screen.queryByText(/^Konten$/)).toBeNull();
    expect(screen.queryByText(/^Fehlerprotokoll$/)).toBeNull();
    expect(screen.queryByLabelText('Neuer Kreis')).toBeNull();
    await pressLabel(/^Aktiver Brüderkreis 2, /);
    await screen.findByText(/Wartet auf Bestätigung \(1\)/);
    expect(screen.queryByLabelText(/umbenennen$/)).toBeNull();
    expect(screen.getByLabelText('Person für Aktiver Brüderkreis 2 suchen')).toBeTruthy();
  });

  it('Kontensuche: Liste bleibt beim Tippen stehen, Suchfeld bleibt dasselbe', async () => {
    await startApp();
    await loginAs('admin');
    await pressLabel('Verwaltung');
    await press(/^Konten$/);
    await screen.findByText('Bilal Kaya');
    const field = await screen.findByLabelText('Konten durchsuchen');
    // Langsamer Server: ohne Fix ersetzt das Lade-Skelett die Liste und die Seite springt.
    setPreviewLatency(300);
    for (const value of ['f', 'fa', 'fat']) {
      fireEvent.changeText(field, value);
      // Kein Lade-Skelett, das die Liste ersetzt: die alte Liste bleibt sichtbar, bis neue Treffer da sind.
      expect(screen.queryByLabelText('Wird geladen')).toBeNull();
      expect(screen.getByTestId('konten-liste')).toBeTruthy();
    }
    let sawSkeleton = false;
    await waitFor(() => {
      if (screen.queryByLabelText('Wird geladen')) sawSkeleton = true;
      expect(screen.queryByText('Bilal Kaya')).toBeNull();
    }, { interval: 5 });
    setPreviewLatency(null);
    expect(sawSkeleton).toBe(false);
    expect(screen.getByText('Fatima Demir')).toBeTruthy();
    expect(screen.queryByLabelText('Wird geladen')).toBeNull();
    // Dasselbe Eingabefeld (kein Neuaufbau): Fokus und Cursor bleiben erhalten.
    expect(screen.getByLabelText('Konten durchsuchen')).toBe(field);
  });
});
