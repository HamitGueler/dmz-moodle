import { courseIdFromSegment, coursePath, courseSegment, slugify } from '../paths';

const id = '3f2a9c1e-1b2c-4d5e-8f90-a1b2c3d4e5f6';

describe('Kursadressen', () => {
  it('schreibt Umlaute aus und ersetzt Sonderzeichen', () => {
    expect(slugify('Tajwid für Anfänger')).toBe('tajwid-fuer-anfaenger');
    expect(slugify('Usul al-Fiqh: Grundlagen (Teil 2)')).toBe('usul-al-fiqh-grundlagen-teil-2');
    expect(slugify('Straße & Ölmühle')).toBe('strasse-oelmuehle');
    expect(slugify('Qurʾān – Tafsīr')).toBe('qur-an-tafsir');
  });

  it('kürzt lange Namen an einer Wortgrenze', () => {
    const slug = slugify('Ein sehr langer Kursname der weit über die erlaubte Länge hinausgeht und weitergeht');
    expect(slug.length).toBeLessThanOrEqual(48);
    expect(slug.endsWith('-')).toBe(false);
  });

  it('setzt Name und ID zusammen und liest die ID wieder heraus', () => {
    expect(coursePath({ id, title: 'Tajwid für Anfänger' })).toBe(`/kurse/tajwid-fuer-anfaenger-${id}`);
    expect(courseIdFromSegment(`tajwid-fuer-anfaenger-${id}`)).toBe(id);
    expect(courseIdFromSegment(`alter-name-${id.toUpperCase()}`)).toBe(id);
  });

  it('nimmt auch die reine ID und Namen ohne Buchstaben', () => {
    expect(courseIdFromSegment(id)).toBe(id);
    expect(courseSegment({ id, title: '!!!' })).toBe(id);
    expect(courseIdFromSegment('unbekannt')).toBe('unbekannt');
  });
});
