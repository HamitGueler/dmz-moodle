import type { Crumb } from '../components/Layout';
import { useQuiz } from '../data/queries';
import { useCourseRoute } from './courseRoute';

/** Pfad „Kurse › Kurs [› Quiz] › …“ für Unterseiten eines Kurses (README, Abschnitt 3 „Adressen“). */
export function useCourseCrumbs(opts: { quiz?: boolean; tail?: string[] } = {}): Crumb[] {
  const { courseId, quizId, base, course } = useCourseRoute();
  const quiz = useQuiz(courseId, opts.quiz ? quizId : undefined);
  const crumbs: Crumb[] = [
    { label: 'Kurse', href: '/kurse' },
    { label: course.data?.title ?? 'Kurs', href: base },
  ];
  if (opts.quiz && quizId) crumbs.push({ label: quiz.data?.title ?? 'Quiz', href: `${base}/quiz/${quizId}` });
  for (const t of opts.tail ?? []) crumbs.push({ label: t });
  return crumbs;
}
