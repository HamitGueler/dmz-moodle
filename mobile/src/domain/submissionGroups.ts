import type { Submission } from '../data/types';

/** Gruppe der Abgabenliste: ein Kreis oder „Ohne Kreis“ (README, Abschnitt 5 „Quizze“). */
export type SubmissionGroup<T> = { key: string; label: string; items: T[]; awaiting: number };

export const NO_CIRCLE_LABEL = 'Ohne Kreis';

/** Gruppiert Abgaben nach Kreis: Kreise alphabetisch, „Ohne Kreis“ zuletzt; Reihenfolge innerhalb bleibt. */
export function groupSubmissions<T extends Pick<Submission, 'circleId' | 'circleName' | 'status'>>(items: T[]): SubmissionGroup<T>[] {
  const byKey = new Map<string, SubmissionGroup<T>>();
  for (const s of items) {
    const key = s.circleId ?? '';
    let group = byKey.get(key);
    if (!group) {
      group = { key, label: s.circleId ? (s.circleName ?? 'Kreis') : NO_CIRCLE_LABEL, items: [], awaiting: 0 };
      byKey.set(key, group);
    }
    group.items.push(s);
    if (s.status === 'AwaitingReview') group.awaiting += 1;
  }
  return [...byKey.values()].sort((a, b) => (a.key === '' ? 1 : b.key === '' ? -1 : a.label.localeCompare(b.label, 'de')));
}
