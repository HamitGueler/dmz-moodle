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
} as const;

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

export const isCommunityCode = (value: string) => /^\d{4}$/.test(value);

/** Schlüsseleingabe tolerant: Groß-/Kleinschreibung, Bindestriche und Leerzeichen egal. */
export const normalizeEnrollmentKey = (value: string) => value.replace(/[^a-z0-9]/gi, '').toUpperCase();

/** Anzeige in Vierergruppen: K7QM-4XPA. */
export const formatEnrollmentKey = (key: string) => (key.length === 8 ? `${key.slice(0, 4)}-${key.slice(4)}` : key);
