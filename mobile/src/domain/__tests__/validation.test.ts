import * as v from '../validation';

describe('Eingaberegeln', () => {
  it('Benutzername', () => {
    expect(v.usernameError('ab')).toBeDefined();
    expect(v.usernameError('Amina.K')).toBeUndefined();
    expect(v.usernameError('amina k')).toMatch(/Kleinbuchstaben/);
    expect(v.normalizeUsername('  Amina.K ')).toBe('amina.k');
  });
  it('Passwort mindestens 10 Zeichen', () => {
    expect(v.passwordError('kurz')).toMatch(/10 Zeichen/);
    expect(v.passwordError('lang-genug-1')).toBeUndefined();
  });
  it('Name und Kurstitel', () => {
    expect(v.displayNameError('  ')).toBeDefined();
    expect(v.displayNameError('x'.repeat(81))).toBeDefined();
    expect(v.courseTitleError('AB')).toMatch(/mindestens 3/);
    expect(v.courseTitleError('Tajwid')).toBeUndefined();
    expect(v.courseTitleError('x'.repeat(121))).toBeDefined();
    expect(v.sectionTitleError('')).toBeDefined();
    expect(v.sectionTitleError('x'.repeat(121))).toBeDefined();
    expect(v.sectionTitleError('Woche 1')).toBeUndefined();
  });
  it('Gemeinschaftscode', () => {
    expect(v.isCommunityCode('1234')).toBe(true);
    expect(v.isCommunityCode('12a4')).toBe(false);
  });
  it('Kursschlüssel tolerant eingeben und lesbar anzeigen', () => {
    expect(v.normalizeEnrollmentKey(' k7qm-4xpa ')).toBe('K7QM4XPA');
    expect(v.formatEnrollmentKey('K7QM4XPA')).toBe('K7QM-4XPA');
    expect(v.formatEnrollmentKey('ABC')).toBe('ABC');
  });

  it('Links nur mit http(s)', () => {
    expect(v.urlError('https://example.org')).toBeUndefined();
    expect(v.urlError('javascript:alert(1)')).toBeDefined();
    expect(v.urlError('kein link')).toBeDefined();
  });

  it('Dateitypen und Größe wie im Backend', () => {
    expect(v.contentTypeFor('Skript.PDF')).toBe('application/pdf');
    expect(v.contentTypeFor('seite.html')).toBeUndefined();
    expect(v.contentTypeFor('bild.svg')).toBeUndefined();
    expect(v.fileError('film.mp4', v.limits.fileMaxBytes + 1)).toBeDefined();
    expect(v.fileError('vortrag.mp3', 1000)).toBeUndefined();
  });

  it('Kreisname und Material', () => {
    expect(v.circleNameError('A')).toBeDefined();
    expect(v.circleNameError('Brüderkreis')).toBeUndefined();
    expect(v.materialTitleError(' ')).toBeDefined();
    expect(v.materialBodyError('Text')).toBeUndefined();
  });

  it('Quizfragen wie im Backend', () => {
    expect(v.quizTitleError('  ')).toBeDefined();
    expect(v.questionError(2, 'SingleChoice', 'Frage?', 1, [{ text: 'A', correct: true }, { text: 'B', correct: true }])).toBe('Frage 2: Bitte genau eine richtige Antwort markieren.');
    expect(v.questionError(1, 'MultipleChoice', 'Frage?', 1, [{ text: 'A', correct: false }, { text: 'B', correct: false }])).toMatch(/mindestens eine richtige/);
    expect(v.questionError(1, 'TrueFalse', 'Stimmt das?', 1, [{ text: 'Wahr', correct: true }, { text: 'Falsch', correct: false }])).toBeUndefined();
    expect(v.questionError(1, 'Text', 'Erkläre.', 101, [])).toMatch(/Punkte/);
    expect(v.questionError(1, 'SingleChoice', '', 1, [])).toMatch(/Bitte eine Frage/);
  });

  it('Fragetypen Lückentext, Zuordnung, Reihenfolge und Kurzantwort werden geprüft', () => {
    const o = (...t: string[]) => t.map((text) => ({ text, correct: false }));
    expect(v.questionError(1, 'Cloze', 'Das ___ ist das erste, das ___ das letzte.', 1, o('Fajr', 'Isha'))).toBeUndefined();
    expect(v.questionError(1, 'Cloze', 'Ohne Lücke', 1, o('x'))).toMatch(/Lücke/);
    expect(v.questionError(1, 'Cloze', '___ und ___', 1, o('x'))).toMatch(/2 Lücken/);
    expect(v.questionError(1, 'Matching', 'Ordne zu', 1, o('a	b', 'c	d'))).toBeUndefined();
    expect(v.questionError(1, 'Matching', 'Ordne zu', 1, o('a	b'))).toMatch(/Paar/);
    expect(v.questionError(1, 'Matching', 'Ordne zu', 1, o('a	b', 'ohne'))).toMatch(/linke und eine rechte/);
    expect(v.questionError(1, 'Ordering', 'Sortiere', 1, o('1', '2'))).toBeUndefined();
    expect(v.questionError(1, 'Ordering', 'Sortiere', 1, o('1'))).toMatch(/zwei/);
    expect(v.questionError(1, 'ShortAnswer', 'Wie?', 1, o('x'))).toBeUndefined();
    expect(v.questionError(1, 'ShortAnswer', 'Wie?', 1, [])).toMatch(/akzeptierte/);
  });

  it('Frist in deutscher Zeit (Sommer- und Winterzeit)', () => {
    expect(v.parseDue('24.12.2026', '18:00')).toEqual({ iso: '2026-12-24T17:00:00.000Z' });
    expect(v.parseDue('01.07.2026', '18:00')).toEqual({ iso: '2026-07-01T16:00:00.000Z' });
    expect(v.parseDue('31.02.2026', '10:00')).toHaveProperty('error');
    expect(v.parseDue('2026-12-24', '10:00')).toHaveProperty('error');
    expect(v.parseDue('24.12.2026', '25:00')).toHaveProperty('error');
  });

  it('Bannerbilder', () => {
    expect(v.bannerImageError('foto.JPG', 1000)).toBeUndefined();
    expect(v.bannerImageError('foto.gif', 1000)).toBeDefined();
    expect(v.bannerImageError('foto.png', 6 * 1024 * 1024)).toMatch(/5 MB/);
  });
});


describe('Abschlusstest-Optionen', () => {
  const ok = { timeLimitMinutes: null, maxAttempts: 1, passPercent: null, resultAfterDue: false, dueAt: null };
  it.each([
    [{}, false],
    [{ timeLimitMinutes: 0 }, true],
    [{ timeLimitMinutes: 301 }, true],
    [{ maxAttempts: 6 }, true],
    [{ passPercent: 0 }, true],
    [{ resultAfterDue: true }, true],
    [{ resultAfterDue: true, dueAt: '2026-12-20T10:00:00Z', passPercent: 60, timeLimitMinutes: 30, maxAttempts: 3 }, false],
  ])('%j', (change, invalid) => {
    expect(v.quizOptionsError({ ...ok, ...change }) !== undefined).toBe(invalid);
  });
});
