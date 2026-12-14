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
} as const;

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

export const isCommunityCode = (value: string) => /^\d{4}$/.test(value);

/** Schlüsseleingabe tolerant: Groß-/Kleinschreibung, Bindestriche und Leerzeichen egal. */
export const normalizeEnrollmentKey = (value: string) => value.replace(/[^a-z0-9]/gi, '').toUpperCase();

/** Anzeige in Vierergruppen: K7QM-4XPA. */
export const formatEnrollmentKey = (key: string) => (key.length === 8 ? `${key.slice(0, 4)}-${key.slice(4)}` : key);
