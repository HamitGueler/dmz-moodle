import { courseGroup, groupCourses } from '../courseGroups';

const circle = (id: string) => ({ id, name: id });

describe('Kurse einteilen', () => {
  const confirmed = { circleId: 'schwestern', circleStatus: 'Confirmed' as const };

  it('Kursleitung geht vor Kreis', () => {
    expect(courseGroup({ myRole: 'Teacher', circles: [circle('schwestern')] }, confirmed)).toBe('leite');
  });

  it('Kurs des eigenen, bestätigten Kreises ist „Mein Kreis“, auch mit mehreren Kreisen', () => {
    expect(courseGroup({ myRole: null, circles: [circle('brueder'), circle('schwestern')] }, confirmed)).toBe('kreis');
    expect(courseGroup({ myRole: 'Student', circles: [circle('schwestern')] }, confirmed)).toBe('kreis');
  });

  it('Schlüsselkurse und fremde Kreise sind „Weitere Kurse“, ebenso bei unbestätigtem Kreis', () => {
    expect(courseGroup({ myRole: 'Student', circles: [] }, confirmed)).toBe('weitere');
    expect(courseGroup({ myRole: 'Student', circles: [circle('brueder')] }, confirmed)).toBe('weitere');
    expect(courseGroup({ myRole: null, circles: [circle('schwestern')] }, { circleId: 'schwestern', circleStatus: 'Pending' })).toBe('weitere');
  });

  it('gruppiert eine Liste', () => {
    const g = groupCourses([{ myRole: 'Teacher' as const, circles: [] }, { myRole: null, circles: [circle('schwestern')] }, { myRole: 'Student' as const, circles: [] }], confirmed);
    expect([g.leite.length, g.kreis.length, g.weitere.length]).toEqual([1, 1, 1]);
  });
});
