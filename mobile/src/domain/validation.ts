import type { QuestionKind } from '../data/types';
import { countGaps, splitPair } from './scoring';

/**
 * Eingaberegeln für sofortige Rückmeldung im Formular (README, Abschnitt 5). Gleiche Grenzen
 * und Texte wie im Backend (DmzMoodle.Domain/Validation.cs); geprüft wird dort noch einmal.
 */
export const limits = {
  usernameMin: 3,
  usernameMax: 32,
  passwordMin: 10,
  displayNameMax: 80,
  courseTitleMax: 120,
  courseDescriptionMax: 4000,
  sectionTitleMax: 120,
  enrollmentKeyLength: 8,
  circleNameMax: 80,
  materialTitleMax: 120,
  materialBodyMax: 50_000,
  urlMax: 2000,
  fileMaxBytes: 50 * 1024 * 1024,
  bannerImageMaxBytes: 5 * 1024 * 1024,
  quizTitleMax: 120,
  quizDescriptionMax: 2000,
  questionPromptMax: 2000,
  optionTextMax: 500,
  answerTextMax: 4000,
  questionsMax: 50,
  optionsMax: 10,
  pointsMax: 100,
} as const;

/** Bannerbilder: nur PNG, JPEG, WebP (wie im Backend). */
export const bannerImageTypes: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

export function bannerImageError(fileName: string, size: number): string | undefined {
  if (size <= 0) return 'Das Bild ist leer.';
  if (size > limits.bannerImageMaxBytes) return 'Das Bild ist zu groß (höchstens 5 MB).';
  const ext = fileName.includes('.') ? fileName.slice(fileName.lastIndexOf('.')).toLowerCase() : '';
  return bannerImageTypes[ext] ? undefined : 'Bitte ein Bild im Format PNG, JPEG oder WebP wählen.';
}

export const quizOptionLimits = { timeLimitMax: 300, attemptsMax: 5 };

/** Spiegelt Validation.QuizOptionsError im Backend. */
export function quizOptionsError(o: { timeLimitMinutes: number | null; maxAttempts: number; passPercent: number | null; resultAfterDue: boolean; dueAt: string | null }): string | undefined {
  if (o.timeLimitMinutes !== null && (o.timeLimitMinutes < 1 || o.timeLimitMinutes > quizOptionLimits.timeLimitMax)) return `Das Zeitlimit liegt zwischen 1 und ${quizOptionLimits.timeLimitMax} Minuten.`;
  if (o.maxAttempts < 1 || o.maxAttempts > quizOptionLimits.attemptsMax) return `Erlaubt sind 1 bis ${quizOptionLimits.attemptsMax} Versuche.`;
  if (o.passPercent !== null && (o.passPercent < 1 || o.passPercent > 100)) return 'Die Bestehensgrenze liegt zwischen 1 und 100 Prozent.';
  if (o.resultAfterDue && o.dueAt === null) return '„Ergebnis erst nach der Frist“ braucht eine Frist.';
  return undefined;
}

export function quizTitleError(title: string): string | undefined {
  const t = title.trim();
  if (!t) return 'Bitte einen Titel für das Quiz angeben.';
  return t.length > limits.quizTitleMax ? `Der Titel darf höchstens ${limits.quizTitleMax} Zeichen haben.` : undefined;
}

/** Prüft eine Frage wie Validation.QuestionError im Backend; position ist 1-basiert. */
export function questionError(position: number, kind: QuestionKind, prompt: string, points: number, options: { text: string; correct: boolean }[]): string | undefined {
  const prefix = `Frage ${position}: `;
  const p = prompt.trim();
  if (!p) return prefix + 'Bitte eine Frage eingeben.';
  if (p.length > limits.questionPromptMax) return prefix + `Die Frage darf höchstens ${limits.questionPromptMax} Zeichen haben.`;
  if (!Number.isInteger(points) || points < 0 || points > limits.pointsMax) return prefix + `Punkte müssen zwischen 0 und ${limits.pointsMax} liegen.`;
  if (kind === 'Text' || kind === 'FileUpload' || kind === 'Audio') return options.length === 0 ? undefined : prefix + 'Diese Frage hat keine Antwortoptionen.';
  if (options.some((o) => !o.text.trim())) return prefix + 'Bitte alle Antwortoptionen ausfüllen.';
  if (options.some((o) => o.text.trim().length > limits.optionTextMax)) return prefix + `Eine Antwort darf höchstens ${limits.optionTextMax} Zeichen haben.`;
  if (kind === 'Cloze' || kind === 'Matching' || kind === 'Ordering' || kind === 'ShortAnswer') {
    if (options.length > limits.optionsMax) return prefix + `Höchstens ${limits.optionsMax} Einträge.`;
    if (kind === 'Cloze') {
      const gaps = countGaps(p);
      if (gaps === 0) return prefix + 'Bitte mindestens eine Lücke mit „___“ in den Text setzen.';
      if (gaps !== options.length) return prefix + `Der Text hat ${gaps} Lücken, aber ${options.length} Lösungen.`;
    }
    if (kind === 'Matching') {
      if (options.length < 2) return prefix + 'Bitte mindestens zwei Paare angeben.';
      if (options.some((o) => !splitPair(o.text))) return prefix + 'Jedes Paar braucht eine linke und eine rechte Seite.';
    }
    if (kind === 'Ordering' && options.length < 2) return prefix + 'Bitte mindestens zwei Einträge angeben.';
    if (kind === 'ShortAnswer' && options.length < 1) return prefix + 'Bitte mindestens eine akzeptierte Antwort angeben.';
    return undefined;
  }
  const correct = options.filter((o) => o.correct).length;
  if (kind === 'TrueFalse' && (options.length !== 2 || correct !== 1)) return prefix + 'Bitte „Wahr“ oder „Falsch“ als richtige Antwort wählen.';
  if ((kind === 'SingleChoice' || kind === 'MultipleChoice') && (options.length < 2 || options.length > limits.optionsMax)) return prefix + `Bitte 2 bis ${limits.optionsMax} Antwortoptionen angeben.`;
  if (kind === 'SingleChoice' && correct !== 1) return prefix + 'Bitte genau eine richtige Antwort markieren.';
  if (kind === 'MultipleChoice' && correct < 1) return prefix + 'Bitte mindestens eine richtige Antwort markieren.';
  return undefined;
}

/**
 * Frist aus Datum „TT.MM.JJJJ“ und Uhrzeit „HH:MM“ (deutsche Zeit) als ISO-Zeitpunkt.
 * Gibt einen Fehlertext zurück, wenn die Eingabe nicht passt.
 */
export function parseDue(date: string, time: string): { iso: string } | { error: string } {
  const d = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(date.trim());
  if (!d) return { error: 'Datum bitte als TT.MM.JJJJ eingeben, z. B. 24.12.2026.' };
  const t = /^(\d{1,2}):(\d{2})$/.exec(time.trim() || '23:59');
  if (!t) return { error: 'Uhrzeit bitte als HH:MM eingeben, z. B. 18:00.' };
  const [day, month, year, hour, minute] = [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2])];
  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) return { error: 'Bitte ein gültiges Datum und eine gültige Uhrzeit eingeben.' };
  // Deutsche Zeit: Versatz für genau diesen Tag bestimmen (Sommer- oder Winterzeit).
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const offset = berlinOffsetMinutes(new Date(guess));
  if (new Date(Date.UTC(year, month - 1, day)).getUTCMonth() !== month - 1) return { error: 'Bitte ein gültiges Datum eingeben.' };
  return { iso: new Date(guess - offset * 60_000).toISOString() };
}

function berlinOffsetMinutes(at: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour') % 24, get('minute'));
  return Math.round((local - at.getTime()) / 60_000);
}

/** Erlaubte Dateitypen für Lernmaterial, wie im Backend (keine ausführbaren Dateien, kein HTML, kein SVG). */
export const allowedFileTypes: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.txt': 'text/plain',
};

export const normalizeUsername = (value: string) => value.trim().toLowerCase();

export function usernameError(value: string): string | undefined {
  const v = normalizeUsername(value);
  if (v.length < limits.usernameMin || v.length > limits.usernameMax) return `Der Benutzername braucht ${limits.usernameMin} bis ${limits.usernameMax} Zeichen.`;
  if (!/^[a-z0-9._-]+$/.test(v)) return 'Erlaubt sind Kleinbuchstaben, Ziffern, Punkt, Bindestrich und Unterstrich.';
  return undefined;
}

export function passwordError(value: string): string | undefined {
  if (value.length < limits.passwordMin) return `Das Passwort braucht mindestens ${limits.passwordMin} Zeichen.`;
  return undefined;
}

export function displayNameError(value: string): string | undefined {
  const v = value.trim();
  if (!v) return 'Bitte einen Namen angeben.';
  if (v.length > limits.displayNameMax) return `Der Name darf höchstens ${limits.displayNameMax} Zeichen haben.`;
  return undefined;
}

export function courseTitleError(value: string): string | undefined {
  const v = value.trim();
  if (v.length < 3) return 'Der Kurstitel braucht mindestens 3 Zeichen.';
  if (v.length > limits.courseTitleMax) return `Der Kurstitel darf höchstens ${limits.courseTitleMax} Zeichen haben.`;
  return undefined;
}

export function sectionTitleError(value: string): string | undefined {
  const v = value.trim();
  if (!v) return 'Bitte einen Titel für den Abschnitt angeben.';
  if (v.length > limits.sectionTitleMax) return `Der Titel darf höchstens ${limits.sectionTitleMax} Zeichen haben.`;
  return undefined;
}

export function circleNameError(value: string): string | undefined {
  const v = value.trim();
  if (v.length < 2) return 'Der Name des Kreises braucht mindestens 2 Zeichen.';
  if (v.length > limits.circleNameMax) return `Der Name darf höchstens ${limits.circleNameMax} Zeichen haben.`;
  return undefined;
}

export function materialTitleError(value: string): string | undefined {
  const v = value.trim();
  if (!v) return 'Bitte einen Titel für das Material angeben.';
  if (v.length > limits.materialTitleMax) return `Der Titel darf höchstens ${limits.materialTitleMax} Zeichen haben.`;
  return undefined;
}

export function materialBodyError(value: string): string | undefined {
  if (!value.trim()) return 'Bitte einen Text eingeben.';
  if (value.length > limits.materialBodyMax) return 'Der Text darf höchstens 50.000 Zeichen haben.';
  return undefined;
}

/** Nur vollständige http(s)-Adressen; keine javascript:- oder data:-Links. */
export function urlError(value: string): string | undefined {
  const v = value.trim();
  if (!v) return 'Bitte eine Adresse angeben.';
  if (v.length > limits.urlMax) return `Die Adresse darf höchstens ${limits.urlMax} Zeichen haben.`;
  try {
    const u = new URL(v);
    if ((u.protocol === 'https:' || u.protocol === 'http:') && u.hostname) return undefined;
  } catch {
    // ungültig
  }
  return 'Bitte eine vollständige Adresse mit https:// angeben.';
}

export function contentTypeFor(fileName: string): string | undefined {
  const dot = fileName.lastIndexOf('.');
  return dot < 0 ? undefined : allowedFileTypes[fileName.slice(dot).toLowerCase()];
}

export function fileError(fileName: string, size: number): string | undefined {
  if (!fileName.trim() || size <= 0) return 'Bitte eine Datei auswählen.';
  if (size > limits.fileMaxBytes) return 'Die Datei ist zu groß (höchstens 50 MB).';
  if (!contentTypeFor(fileName)) return 'Dieser Dateityp wird nicht unterstützt. Erlaubt sind PDF, Bilder, Audio, Video und Office-Dokumente.';
  return undefined;
}

/** Audio-Antworten: nur Audiodateien (Aufnahme als WebM oder hochgeladen). */
export function audioAnswerError(fileName: string, size: number): string | undefined {
  const problem = fileError(fileName, size);
  if (problem) return problem;
  return /\.(mp3|m4a|wav|ogg|webm)$/i.test(fileName) ? undefined : 'Bitte eine Audiodatei (MP3, M4A, WAV, OGG, WebM) wählen.';
}

export const isCommunityCode = (value: string) => /^\d{4}$/.test(value);

/** Schlüsseleingabe tolerant: Groß-/Kleinschreibung, Bindestriche und Leerzeichen egal. */
export const normalizeEnrollmentKey = (value: string) => value.replace(/[^a-z0-9]/gi, '').toUpperCase();

/** Anzeige in Vierergruppen: K7QM-4XPA. */
export const formatEnrollmentKey = (key: string) => (key.length === 8 ? `${key.slice(0, 4)}-${key.slice(4)}` : key);
