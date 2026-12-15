/**
 * Lesbare Adressen für Kurse (README, Abschnitt 3 „Adressen“): /kurse/{name}-{id}, z. B.
 * /kurse/tajwid-fuer-anfaenger-3f2a9c1e-…. Maßgeblich ist nur die ID am Ende: /kurse/{id} allein und
 * ein veralteter Name nach einer Umbenennung öffnen denselben Kurs; die App schreibt die Adresse dann
 * auf den aktuellen Namen um.
 */
const UUID_AT_END = /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const MAX_SLUG = 48;

/** Kursname als Adressteil: klein, Umlaute ausgeschrieben, nur a–z, 0–9 und Bindestriche. */
export function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.length <= MAX_SLUG ? slug : slug.slice(0, MAX_SLUG).replace(/-+[^-]*$/, '') || slug.slice(0, MAX_SLUG);
}

/** Adressteil eines Kurses: „name-id“, ohne verwertbaren Namen nur die ID. */
export function courseSegment(course: { id: string; title: string }): string {
  const slug = slugify(course.title);
  return slug ? `${slug}-${course.id}` : course.id;
}

/** Adresse der Kursseite. */
export function coursePath(course: { id: string; title: string }): `/kurse/${string}` {
  return `/kurse/${courseSegment(course)}`;
}

/** Kurs-ID aus dem Adressteil; ohne erkennbare ID am Ende der ganze Teil (alte Links mit reiner ID). */
export function courseIdFromSegment(segment: string): string {
  const match = UUID_AT_END.exec(segment);
  return match?.[1] ? match[1].toLowerCase() : segment;
}
