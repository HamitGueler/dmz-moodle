import type { CircleStatus, CourseAudience, CourseRole, CourseStatus, QuestionKind, UserRole } from '../data/types';

/** Deutsche Bezeichnungen und Formatierung (README, Abschnitt 3 „Sprache“). */
export const roleLabel: Record<UserRole, string> = { Admin: 'Admin', Teacher: 'Lehrkraft', Student: 'Schüler·in' };
export const courseRoleLabel: Record<CourseRole, string> = { Teacher: 'Kursleitung', Student: 'Teilnehmend' };
export const statusLabel: Record<CourseStatus, string> = { Draft: 'Entwurf', Published: 'Veröffentlicht', Archived: 'Archiviert' };
export const audienceLabel: Record<CourseAudience, string> = { Enrolled: 'Nur mit Kursschlüssel', Community: 'Ganze Gemeinschaft', Circles: 'Bestimmte Kreise' };
export const audienceDescription: Record<CourseAudience, string> = {
  Enrolled: 'Nur wer eingeladen ist oder den Kursschlüssel kennt, sieht den Kurs.',
  Community: 'Alle Mitglieder sehen den Kurs ohne Schlüssel, z. B. Tajwid für Brüder und Schwestern.',
  Circles: 'Nur bestätigte Mitglieder der gewählten Kreise sehen den Kurs ohne Schlüssel.',
};
export const circleStatusLabel: Record<CircleStatus, string> = { None: 'Kein Kreis', Pending: 'Wartet auf Bestätigung', Confirmed: 'Bestätigt' };

/** Dateigröße deutsch: „820 KB“, „3,4 MB“. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toLocaleString('de-DE', { maximumFractionDigits: 1 })} MB`;
}

const dateFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin' });

export function formatDate(iso: string): string {
  return dateFormat.format(new Date(iso));
}

/** „gerade eben“, „vor 5 Min.“, „vor 3 Std.“, „gestern“, „vor 4 Tagen“, sonst Datum. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
  const minutes = Math.floor(diff / 60_000);
  if (minutes < 1) return 'gerade eben';
  if (minutes < 60) return `vor ${minutes} Min.`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `vor ${hours} Std.`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'gestern';
  if (days < 7) return `vor ${days} Tagen`;
  return formatDate(iso);
}

export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Begrüßung nach Tageszeit (Europe/Berlin). */
export function greeting(now: Date = new Date()): string {
  // formatToParts statt format: „de-DE“ liefert sonst „08 Uhr“, und Number() ergäbe NaN.
  const parts = new Intl.DateTimeFormat('de-DE', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Berlin' }).formatToParts(now);
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 12);
  if (hour < 11) return 'Guten Morgen';
  if (hour < 18) return 'Hallo';
  return 'Guten Abend';
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? '?';
  const last = parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

/**
 * Feste Kursfarbe aus der ID (gleicher Kurs, gleiche Farbe auf allen Geräten), aus einer
 * ruhigen Palette passend zu Marineblau und Beige.
 */
export const courseAccents = ['#2F404C', '#3E6B73', '#5B4E7A', '#7A5A3A', '#2E6B47', '#1F5A8A', '#8A4B5C', '#4E5D2E'] as const;

export function courseAccent(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) >>> 0;
  return courseAccents[hash % courseAccents.length] ?? courseAccents[0];
}

export const questionKindLabel: Record<QuestionKind, string> = {
  SingleChoice: 'Single Choice',
  MultipleChoice: 'Multiple Choice',
  TrueFalse: 'Wahr oder falsch',
  Text: 'Textaufgabe',
};

const dateTimeFormat = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });

/** „24.12.2026, 18:00“ in deutscher Zeit. */
export function formatDateTime(iso: string): string {
  return dateTimeFormat.format(new Date(iso));
}

/** Datum und Uhrzeit getrennt für Eingabefelder („24.12.2026“, „18:00“). */
export function splitDateTime(iso: string): { date: string; time: string } {
  const [date = '', time = ''] = formatDateTime(iso).split(', ');
  return { date, time };
}

/** Text für die Frist: „Frist: 24.12.2026, 18:00“, „Frist abgelaufen“ oder „Keine Frist“. */
export function dueLabel(dueAt: string | null, now: Date = new Date()): string {
  if (!dueAt) return 'Keine Frist';
  return now.getTime() > new Date(dueAt).getTime() ? `Frist abgelaufen (${formatDateTime(dueAt)})` : `Frist: ${formatDateTime(dueAt)}`;
}

export function scoreLabel(score: number, max: number): string {
  return `${score} von ${max} ${max === 1 ? 'Punkt' : 'Punkten'}`;
}

/** Bannerfarbe eines Kurses: selbst gewählt oder automatisch aus der ID. */
export function bannerColor(course: { id: string; banner?: { color: string | null } | null }): string {
  return course.banner?.color ?? courseAccent(course.id);
}
