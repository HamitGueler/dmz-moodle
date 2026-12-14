import { courseAccent, courseAccents, formatDate, formatRelative, greeting, initials, plural } from '../format';

describe('Formatierung', () => {
  const now = new Date('2026-12-14T12:00:00Z');
  it('relative Zeitangaben', () => {
    expect(formatRelative('2026-12-14T11:59:40Z', now)).toBe('gerade eben');
    expect(formatRelative('2026-12-14T11:55:00Z', now)).toBe('vor 5 Min.');
    expect(formatRelative('2026-12-14T09:00:00Z', now)).toBe('vor 3 Std.');
    expect(formatRelative('2026-12-13T10:00:00Z', now)).toBe('gestern');
    expect(formatRelative('2026-12-10T10:00:00Z', now)).toBe('vor 4 Tagen');
    expect(formatRelative('2026-11-01T10:00:00Z', now)).toBe('01.11.2026');
  });
  it('Datum in deutscher Zeit', () => expect(formatDate('2026-12-31T23:30:00Z')).toBe('01.01.2027'));
  it('Mehrzahl', () => {
    expect(plural(1, 'Kurs', 'Kurse')).toBe('1 Kurs');
    expect(plural(3, 'Kurs', 'Kurse')).toBe('3 Kurse');
  });
  it('Begrüßung nach Berliner Uhrzeit', () => {
    expect(greeting(new Date('2026-12-14T07:00:00Z'))).toBe('Guten Morgen');
    expect(greeting(new Date('2026-12-14T12:00:00Z'))).toBe('Hallo');
    expect(greeting(new Date('2026-12-14T19:00:00Z'))).toBe('Guten Abend');
  });
  it('Initialen', () => {
    expect(initials('Amina Yilmaz')).toBe('AY');
    expect(initials('Bilal')).toBe('B');
    expect(initials('')).toBe('?');
  });
  it('Kursfarbe ist stabil je ID und aus der Palette', () => {
    const a = courseAccent('abc-123');
    expect(courseAccent('abc-123')).toBe(a);
    expect(courseAccents).toContain(a);
  });
});
