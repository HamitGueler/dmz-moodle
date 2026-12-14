import type { Crumb } from '../components/Layout';
import { useCourse, useQuiz } from '../data/queries';

/** Pfad „Kurse › Kurs [› Quiz] › …“ für Unterseiten eines Kurses (README, Abschnitt 3 „Adressen“). */
export function useCourseCrumbs(courseId: string, opts: { quizId?: string; tail?: string[] } = {}): Crumb[] {
  const course = useCourse(courseId);
  const quiz = useQuiz(courseId, opts.quizId);
  const crumbs: Crumb[] = [
    { label: 'Kurse', href: '/kurse' },
    { label: course.data?.title ?? 'Kurs', href: `/kurse/${courseId}` },
  ];
  if (opts.quizId) crumbs.push({ label: quiz.data?.title ?? 'Quiz', href: `/kurse/${courseId}/quiz/${opts.quizId}` });
  for (const t of opts.tail ?? []) crumbs.push({ label: t });
  return crumbs;
}
