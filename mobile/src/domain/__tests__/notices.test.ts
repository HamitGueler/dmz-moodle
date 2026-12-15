import { noticeTitleError, resolveExpiry, shortDay } from '../notices';

const now = new Date('2026-12-15T09:00:00Z');

describe('Hinweise', () => {
  it('prüft den Titel', () => {
    expect(noticeTitleError('ab')).toBeDefined();
    expect(noticeTitleError('Kreis fällt aus')).toBeUndefined();
    expect(noticeTitleError('x'.repeat(121))).toBeDefined();
  });

  it('bestimmt das Ablaufdatum aus der Auswahl', () => {
    expect(resolveExpiry('nie', null, '', now)).toEqual({ expiresAt: null });
    // 1 Woche: Ende des 22.12. in deutscher Zeit (23:59 MEZ = 22:59 UTC).
    expect(resolveExpiry('1w', null, '', now)).toEqual({ expiresAt: '2026-12-22T22:59:00.000Z' });
    expect(resolveExpiry('nachTermin', '2026-12-19T09:00:00Z', '', now)).toEqual({ expiresAt: '2026-12-20T22:59:00.000Z' });
    expect('error' in resolveExpiry('nachTermin', null, '', now)).toBe(true);
    expect(resolveExpiry('datum', null, '24.12.2026', now)).toEqual({ expiresAt: '2026-12-24T22:59:00.000Z' });
    expect('error' in resolveExpiry('datum', null, '01.12.2026', now)).toBe(true);
    expect('error' in resolveExpiry('datum', '2026-12-30T09:00:00Z', '24.12.2026', now)).toBe(true);
    expect('error' in resolveExpiry('1w', '2027-01-30T09:00:00Z', '', now)).toBe(true);
  });

  it('nennt kurze Tage', () => {
    expect(shortDay('2026-12-15T17:00:00Z', now)).toBe('heute');
    expect(shortDay('2026-12-16T08:00:00Z', now)).toBe('morgen');
    expect(shortDay('2026-12-19T09:00:00Z', now)).toBe('Sa., 19.12.');
  });
});
