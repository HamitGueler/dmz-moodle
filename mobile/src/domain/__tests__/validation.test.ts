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
});
