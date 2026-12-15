import type { QuestionKind } from '../data/types';

/**
 * Automatische Bewertung der Fragetypen; spiegelt DmzMoodle.Domain/QuestionScoring.cs (README, §5 „Quizze“).
 * Rückgabe null = die Lehrkraft muss bewerten.
 *
 * Kodierung der Optionen und Antworten:
 * - Lückentext: Lücken „___“ im Fragetext; je Lücke eine Option mit den erlaubten Antworten, durch „|“ getrennt.
 *   Antwort: JSON-Liste der Lücken.
 * - Zuordnung: Option „links⇥rechts“ (Tabulator). Antwort: JSON { optionId: rechte Seite }.
 * - Reihenfolge: Optionen in richtiger Reihenfolge. Antwort: optionIds in der gewählten Reihenfolge.
 * - Kurzantwort: Optionen = akzeptierte Antworten („|“ für Varianten). Antwort: Text.
 */
export const GAP = '___';
export const PAIR_SEP = '\t';

export type ScoringOption = { id: string; text: string; isCorrect: boolean };

export const isManualKind = (kind: QuestionKind) => kind === 'Text' || kind === 'ShortAnswer' || kind === 'FileUpload' || kind === 'Audio';
/** Antwort ist eine hochgeladene Datei (Datei-Abgabe, Audio-Antwort). */
export const isFileKind = (kind: QuestionKind) => kind === 'FileUpload' || kind === 'Audio';

export function countGaps(prompt: string): number {
  return prompt.split(GAP).length - 1;
}

export function splitPair(text: string): { left: string; right: string } | null {
  const i = text.indexOf(PAIR_SEP);
  if (i < 0) return null;
  const left = text.slice(0, i).trim();
  const right = text.slice(i + 1).trim();
  return left && right ? { left, right } : null;
}

/** Klein, Leerraum zusammengezogen: „ Tajwid  “ = „tajwid“. */
export const normalize = (text: string | null | undefined) => (text ?? '').trim().split(/\s+/).filter(Boolean).join(' ').toLowerCase();

export function parseGapAnswers(text: string | null | undefined): string[] {
  try {
    const value: unknown = JSON.parse(text ?? '');
    return Array.isArray(value) ? value.map(String) : [];
  } catch {
    return [];
  }
}

export function parseMatches(text: string | null | undefined): Record<string, string> {
  try {
    const value: unknown = JSON.parse(text ?? '');
    return value && typeof value === 'object' && !Array.isArray(value) ? (Object.fromEntries(Object.entries(value).map(([k, v]) => [k, String(v)])) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

const share = (points: number, right: number, total: number) => (total === 0 ? 0 : Math.floor((points * right) / total));
const variants = (text: string) => text.split('|').map(normalize).filter(Boolean);

/**
 * Auswahl und Wahr/Falsch: nur genau die richtigen Optionen. Lückentext und Zuordnung: anteilig nach richtigen
 * Lücken bzw. Paaren, abgerundet. Reihenfolge: nur ganz richtig. Kurzantwort: volle Punkte bei einer akzeptierten
 * Antwort, sonst null. Textaufgabe: leer = 0, sonst null.
 */
export function scoreAnswer(kind: QuestionKind, points: number, options: ScoringOption[], selected: string[], text: string | null): number | null {
  switch (kind) {
    case 'Text':
    case 'FileUpload':
    case 'Audio':
      // Bei Dateiantworten steht im Text der Dateiname; ohne Datei gibt es 0 Punkte.
      return text?.trim() ? null : 0;
    case 'ShortAnswer':
      if (!text?.trim()) return 0;
      return options.some((o) => variants(o.text).includes(normalize(text))) ? points : null;
    case 'Cloze': {
      const given = parseGapAnswers(text);
      const right = options.filter((o, i) => i < given.length && variants(o.text).includes(normalize(given[i]))).length;
      return share(points, right, options.length);
    }
    case 'Matching': {
      const given = parseMatches(text);
      const right = options.filter((o) => {
        const pair = splitPair(o.text);
        return !!pair && o.id in given && normalize(given[o.id]) === normalize(pair.right);
      }).length;
      return share(points, right, options.length);
    }
    case 'Ordering':
      return options.length === selected.length && options.every((o, i) => selected[i] === o.id) ? points : 0;
    default: {
      const correct = options.filter((o) => o.isCorrect).map((o) => o.id);
      return correct.length === selected.length && correct.every((c) => selected.includes(c)) ? points : 0;
    }
  }
}
