import { parseDue } from './validation';

/**
 * Hinweise und Fristen (README, Abschnitt 5 „Hinweise und Fristen“): Eingaben prüfen und das
 * Ablaufdatum aus einer einfachen Auswahl bestimmen. Wie Validation.Notice* im Backend.
 */
export const noticeLimits = { titleMax: 120, bodyMax: 2000 } as const;

export type ExpiryChoice = 'nie' | 'nachTermin' | '1w' | '2w' | '4w' | 'datum';
export const expiryOptions: { value: ExpiryChoice; label: string }[] = [
  { value: 'nachTermin', label: 'Am Tag nach dem Termin' },
  { value: '1w', label: 'Nach 1 Woche' },
  { value: '2w', label: 'Nach 2 Wochen' },
  { value: '4w', label: 'Nach 4 Wochen' },
  { value: 'datum', label: 'An einem bestimmten Tag' },
  { value: 'nie', label: 'Nie (selbst löschen)' },
];

export function noticeTitleError(title: string): string | undefined {
  const t = title.trim();
  if (t.length < 3) return 'Der Titel braucht mindestens 3 Zeichen.';
  if (t.length > noticeLimits.titleMax) return `Der Titel darf höchstens ${noticeLimits.titleMax} Zeichen haben.`;
  return undefined;
}

const DAY = 86_400_000;
const endOfDay = (base: Date) => {
  // Ende des Tages in deutscher Zeit, damit „nach 1 Woche“ nicht mitten am Tag verschwindet.
  const d = new Date(base);
  const iso = parseDue(new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d), '23:59');
  return 'iso' in iso ? iso.iso : d.toISOString();
};

/** Ablaufzeitpunkt aus der Auswahl; Fehlertext, wenn etwas fehlt oder nicht passt. */
export function resolveExpiry(choice: ExpiryChoice, dueAt: string | null, customDate: string, now: Date = new Date()): { expiresAt: string | null } | { error: string } {
  switch (choice) {
    case 'nie':
      return { expiresAt: null };
    case 'nachTermin':
      if (!dueAt) return { error: 'Für „Am Tag nach dem Termin“ bitte einen Termin angeben.' };
      return { expiresAt: endOfDay(new Date(new Date(dueAt).getTime() + DAY)) };
    case '1w':
    case '2w':
    case '4w': {
      const weeks = Number(choice[0]);
      const at = endOfDay(new Date(now.getTime() + weeks * 7 * DAY));
      if (dueAt && new Date(at) < new Date(dueAt)) return { error: 'Der Hinweis würde vor dem Termin verschwinden. Bitte später ablaufen lassen.' };
      return { expiresAt: at };
    }
    case 'datum': {
      const parsed = parseDue(customDate, '23:59');
      if ('error' in parsed) return parsed;
      if (new Date(parsed.iso) <= now) return { error: 'Das Ablaufdatum muss in der Zukunft liegen.' };
      if (dueAt && new Date(parsed.iso) < new Date(dueAt)) return { error: 'Das Ablaufdatum darf nicht vor dem Termin liegen.' };
      return { expiresAt: parsed.iso };
    }
  }
}

/** „bis 22.12.“, „heute“, „morgen“ für Ablauf- und Termintexte. */
export function shortDay(iso: string, now: Date = new Date()): string {
  const fmt = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric' }).format(d);
  const day = fmt(new Date(iso));
  if (day === fmt(now)) return 'heute';
  if (day === fmt(new Date(now.getTime() + DAY))) return 'morgen';
  return new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', weekday: 'short', day: '2-digit', month: '2-digit' }).format(new Date(iso));
}
