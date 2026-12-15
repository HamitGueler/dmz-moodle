import { useEffect } from 'react';
import { type Href, useLocalSearchParams, useRouter } from 'expo-router';
import { useCourse } from '../data/queries';
import { courseIdFromSegment, courseSegment } from '../domain/paths';
import { useCleanUrl } from './useCleanUrl';

/**
 * Kursadresse der aktuellen Seite (README, Abschnitt 3 „Adressen“). Liest die ID aus /kurse/{name}-{id},
 * schreibt einen veralteten oder fehlenden Namen auf den aktuellen um und liefert die Basisadresse für
 * Unterseiten (Quiz, Teilnehmende, Bearbeiten).
 */
export function useCourseRoute() {
  const params = useLocalSearchParams<{ id: string; quizId?: string }>();
  const segment = params.id ?? '';
  const courseId = courseIdFromSegment(segment);
  const course = useCourse(courseId);
  const router = useRouter();
  const canonical = course.data ? courseSegment(course.data) : undefined;
  useCleanUrl({ id: segment, quizId: params.quizId });
  useEffect(() => {
    if (canonical && canonical !== segment) router.setParams({ id: canonical });
  }, [canonical, segment, router]);
  const base = `/kurse/${canonical ?? segment}` as const;
  return { courseId, quizId: params.quizId, base, course };
}

/**
 * Zurück-Pfeil: immer zur übergeordneten Seite (Kurs → Kursliste, Quiz → Kurs), nicht durch den
 * Verlauf der zuletzt besuchten Kurse. Liegt die Seite schon im Stapel, springt er dorthin zurück.
 */
export function useUp(href: Href) {
  const router = useRouter();
  return () => router.dismissTo(href);
}
