import * as rules from '../rules';

/** Gleiche Fälle wie im Backend (DmzMoodle.Tests/Unit/CourseAccessTests.cs), damit beide Seiten übereinstimmen. */
describe('Kursregeln', () => {
  it.each([
    ['Student', false],
    ['Teacher', true],
    ['Admin', true],
  ] as const)('Kurs anlegen als %s: %s', (role, expected) => expect(rules.canCreateCourse(role)).toBe(expected));

  it.each([
    ['Admin', null, 'Draft', true],
    ['Teacher', 'Teacher', 'Draft', true],
    ['Teacher', null, 'Published', false],
    ['Student', 'Student', 'Draft', false],
    ['Student', 'Student', 'Published', true],
    ['Student', 'Student', 'Archived', true],
    ['Student', null, 'Published', false],
  ] as const)('sehen: %s/%s/%s → %s', (role, member, status, expected) => expect(rules.canView(role, member, status)).toBe(expected));

  it.each([
    ['Admin', null, true],
    ['Teacher', 'Teacher', true],
    ['Teacher', 'Student', false],
    ['Student', 'Teacher', false],
  ] as const)('verwalten: %s/%s → %s', (role, member, expected) => expect(rules.canManage(role, member)).toBe(expected));

  it('löschen nur bei Entwurf oder Archiv', () => {
    expect(rules.canDelete('Teacher', 'Teacher', 'Draft')).toBe(true);
    expect(rules.canDelete('Teacher', 'Teacher', 'Published')).toBe(false);
    expect(rules.canDelete('Teacher', 'Teacher', 'Archived')).toBe(true);
  });

  it('archivierte Kurse sind schreibgeschützt', () => expect(rules.canEditContent('Admin', null, 'Archived')).toBe(false));

  it.each([
    ['Draft', 'Published', true],
    ['Published', 'Archived', true],
    ['Archived', 'Draft', true],
    ['Archived', 'Published', false],
    ['Draft', 'Draft', false],
  ] as const)('Statuswechsel %s → %s: %s', (from, to, expected) => expect(rules.isAllowedTransition(from, to)).toBe(expected));

  it('Selbsteinschreibung nur in veröffentlichte Kurse', () => {
    expect(rules.canSelfEnroll('Published')).toBe(true);
    expect(rules.canSelfEnroll('Draft')).toBe(false);
  });

  it.each([
    ['Enrolled', 'Confirmed', true, false],
    ['Enrolled', 'None', false, false],
    ['Circles', 'Confirmed', true, true],
    ['Circles', 'Pending', true, false],
    ['Circles', 'Confirmed', false, false],
  ] as const)('Zielgruppe %s/%s/Kreis passt %s → %s', (audience, status, match, expected) => expect(rules.reaches(audience, status, match)).toBe(expected));

  it.each([
    ['Published', true],
    ['Draft', false],
    ['Archived', false],
  ] as const)('über Zielgruppe sichtbar bei %s: %s', (status, expected) => expect(rules.canView('Student', null, status, true)).toBe(expected));

  it.each([
    ['Teacher', 'Teacher', true],
    ['Teacher', null, false],
    ['Student', 'Teacher', false],
    ['Admin', null, true],
  ] as const)('kopieren: %s/%s → %s', (role, member, expected) => expect(rules.canCopy(role, member)).toBe(expected));

  it('Kreise verwaltet nur Admin, zuordnen auch Lehrkraft', () => {
    expect(rules.canManageCircles('Admin')).toBe(true);
    expect(rules.canManageCircles('Teacher')).toBe(false);
    expect(rules.canAssignCircles('Teacher')).toBe(true);
    expect(rules.canAssignCircles('Student')).toBe(false);
  });
});

/** Spiegelt QuizOptionRulesTests im Backend. */
describe('Abschlusstest-Regeln', () => {
  const now = new Date('2026-12-15T10:00:00Z');
  const ago = (minutes: number) => new Date(now.getTime() - minutes * 60_000).toISOString();

  it('Zeitlimit gilt mit Zusatzzeit', () => {
    expect(rules.isTimeUp(null, ago(500), now)).toBe(false);
    expect(rules.isTimeUp(30, ago(30), new Date(now.getTime() + 29_000))).toBe(false);
    expect(rules.isTimeUp(30, ago(31), now)).toBe(true);
    expect(rules.secondsLeft(30, ago(29), now)).toBe(60);
    expect(rules.secondsLeft(30, ago(40), now)).toBe(0);
  });

  it.each([
    [50, 5, 10, true],
    [50, 4, 10, false],
    [100, 10, 10, true],
  ])('Bestehensgrenze %i %%: %i von %i', (percent, score, max, expected) => {
    expect(rules.passed(percent, score, max)).toBe(expected);
  });

  it('ohne Grenze kein Urteil; Ergebnis und Lösungen erst nach Frist und letztem Versuch', () => {
    expect(rules.passed(null, 5, 10)).toBeNull();
    const later = new Date(now.getTime() + 3_600_000).toISOString();
    expect(rules.isResultHidden(true, later, now)).toBe(true);
    expect(rules.isResultHidden(true, ago(60), now)).toBe(false);
    expect(rules.isResultHidden(false, later, now)).toBe(false);
    expect(rules.areSolutionsVisible(true, false, false, true)).toBe(true);
    expect(rules.areSolutionsVisible(false, true, false, true)).toBe(false);
    expect(rules.areSolutionsVisible(false, true, true, false)).toBe(false);
    expect(rules.areSolutionsVisible(false, true, false, false)).toBe(true);
  });
});
