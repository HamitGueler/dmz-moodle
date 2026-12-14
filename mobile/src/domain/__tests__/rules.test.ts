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
    ['Community', 'None', false, true],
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
