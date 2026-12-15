import type { CourseSummary, User } from '../data/types';

/**
 * Einteilung der eigenen Kurse für Startseite, Kursliste und Seitenleiste (README, Abschnitt 3
 * „Navigation“): „Ich leite“ (Kursleitung), „Mein Kreis“ (Kurs gehört zum bestätigten eigenen Kreis)
 * und „Weitere Kurse“ (alles andere, meist per Kursschlüssel beigetreten).
 */
export type CourseGroup = 'leite' | 'kreis' | 'weitere';

export const courseGroupLabel: Record<CourseGroup, string> = { leite: 'Ich leite', kreis: 'Mein Kreis', weitere: 'Weitere Kurse' };

export function courseGroup(course: Pick<CourseSummary, 'myRole' | 'circles'>, user: Pick<User, 'circleId' | 'circleStatus'>): CourseGroup {
  if (course.myRole === 'Teacher') return 'leite';
  if (user.circleStatus === 'Confirmed' && user.circleId && course.circles.some((c) => c.id === user.circleId)) return 'kreis';
  return 'weitere';
}

export function groupCourses<T extends Pick<CourseSummary, 'myRole' | 'circles'>>(courses: T[], user: Pick<User, 'circleId' | 'circleStatus'>): Record<CourseGroup, T[]> {
  const groups: Record<CourseGroup, T[]> = { leite: [], kreis: [], weitere: [] };
  for (const c of courses) groups[courseGroup(c, user)].push(c);
  return groups;
}
