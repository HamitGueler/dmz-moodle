import * as rules from '../../domain/rules';
import {
  circleNameError,
  contentTypeFor,
  courseTitleError,
  displayNameError,
  fileError,
  isCommunityCode,
  materialBodyError,
  materialTitleError,
  normalizeEnrollmentKey,
  normalizeUsername,
  passwordError,
  sectionTitleError,
  urlError,
  usernameError,
} from '../../domain/validation';
import type { Circle, CircleMember, CircleRef, CourseAudience, CourseDetail, CourseRole, CourseStatus, CourseSummary, Material, MaterialKind, Member, Section, User, UserRole } from '../types';

/**
 * Vorschau-Server (README, Abschnitt 11 „Vorschau“): beantwortet die API-Aufrufe direkt in der
 * App, wenn beim Bauen keine Server-Adresse gesetzt ist (Web-Vorschau auf GitHub Pages,
 * Vorschau-APK). Gleiche Endpunkte, Rechte und Fehlertexte wie das Backend, aber stark
 * vereinfacht: keine echten Passwörter, Daten nur im Speicher bzw. im Browser.
 * Nicht für echte Daten gedacht.
 */

export const PREVIEW_PASSWORD = 'vorschau123';
export const PREVIEW_COMMUNITY_CODE = '1234';

type StoredUser = User & { password: string };
/** Datei in der Vorschau: Adresse im Speicher des Browsers bzw. lokale Datei des Geräts (geht beim Neuladen verloren). */
type StoredMaterial = Material & { fileUrl?: string };
type StoredSection = Omit<Section, 'materials'> & { materials: StoredMaterial[] };
type StoredCourse = Omit<CourseDetail, 'myRole' | 'teachers' | 'studentCount' | 'permissions' | 'sections' | 'circles'> & { sections: StoredSection[]; circleIds: string[] };
type Membership = { courseId: string; userId: string; role: CourseRole; joinedAt: string };
type State = { users: StoredUser[]; courses: StoredCourse[]; members: Membership[]; circles: Circle[]; communityCode: string };

// v2: Kreise, Zielgruppen und Material. Ältere Vorschaudaten werden verworfen.
const STORAGE_KEY = 'dmz-moodle-vorschau-v2';
const now = () => new Date().toISOString();
const uid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => ((Math.random() * 16) | (c === 'x' ? 0 : 8)).toString(16));
const version = () => `"${uid().replace(/-/g, '')}"`;

function seed(): State {
  const t = now();
  const circle = (name: string, description: string, position: number): Circle => ({ id: uid(), name, description, position });
  const brothers = circle('Brüderkreis', 'Brüder ab 30 Jahren', 0);
  const youngBrothers = circle('Aktiver Brüderkreis 2', 'Brüder von 20 bis 30 Jahren', 1);
  const sisters = circle('Schwesternkreis', 'Schwestern aller Altersgruppen', 2);
  const user = (username: string, displayName: string, role: UserRole, inCircle: Circle | null = null, pending = false): StoredUser => ({
    id: uid(), username, displayName, role, disabled: false, mustChangePassword: false, createdAt: t, password: PREVIEW_PASSWORD,
    circleId: inCircle?.id ?? null, circleStatus: inCircle ? (pending ? 'Pending' : 'Confirmed') : 'None',
  });
  const admin = user('admin', 'Admin DMZ', 'Admin');
  const teacher = user('lehrer', 'Ustadh Yusuf', 'Teacher');
  const student = user('schueler', 'Amina Yilmaz', 'Student', sisters);
  const others = [
    user('bilal', 'Bilal Kaya', 'Student', brothers),
    user('fatima', 'Fatima Demir', 'Student', sisters),
    user('hamza', 'Hamza Öztürk', 'Student', youngBrothers, true),
    user('mariam', 'Mariam Ahmadi', 'Student', sisters, true),
  ];
  const material = (kind: MaterialKind, title: string, position: number, content: { body?: string; url?: string }): StoredMaterial => ({
    id: uid(), kind, title, body: content.body ?? null, url: content.url ?? null, fileName: null, contentType: null, size: null, position, updatedAt: t, version: version(),
  });
  const section = (title: string, summary: string, position: number, visible = true, materials: StoredMaterial[] = []): StoredSection => ({ id: uid(), title, summary, position, visible, version: version(), materials });
  const course = (title: string, description: string, status: CourseStatus, sections: StoredSection[], key: string | null, audience: CourseAudience = 'Enrolled', circles: Circle[] = []): StoredCourse => ({
    id: uid(), title, description, status, enrollmentKey: key, createdAt: t, updatedAt: t, version: version(), sections, audience, circleIds: circles.map((c) => c.id),
  });
  const tajwid = course('Tajwid für Anfänger', 'Die Regeln der Koranrezitation Schritt für Schritt: Aussprache der Buchstaben, Dehnungen und Pausen. Für Brüder und Schwestern.', 'Published', [
    section('Allgemeines', 'Ablauf, Termine und Ansprechpartner.', 0, true, [
      material('Text', 'Willkommen', 0, { body: '## Willkommen zum Tajwid-Kurs\n\nWir treffen uns **jeden Samstag um 10 Uhr**. Bitte bringt euren Mushaf mit.\n\n- Woche 1: Artikulationsstellen\n- Woche 2: Nun Sakina und Tanwin\n- Woche 3: Dehnungen\n\n> Wer den Koran gut rezitiert, ist mit den edlen Engeln.' }),
      material('Link', 'Rezitation zum Mitlesen', 1, { url: 'https://quran.com' }),
    ]),
    section('Woche 1: Makharidsch', 'Artikulationsstellen der arabischen Buchstaben.', 1, true, [
      material('Text', 'Die fünf Bereiche', 0, { body: '1. Der Mundraum (*al-Dschauf*)\n2. Der Rachen (*al-Halq*)\n3. Die Zunge (*al-Lisan*)\n4. Die Lippen (*asch-Schafatan*)\n5. Die Nase (*al-Chaischum*)' }),
    ]),
    section('Woche 2: Nun Sakina und Tanwin', 'Izhar, Idgham, Iqlab und Ikhfa.', 2),
    section('Woche 3: Madd', 'Natürliche und abgeleitete Dehnungen.', 3, false),
  ], 'K7QM4XPA', 'Community');
  const sira = course('Sira – Leben des Propheten ﷺ', 'Chronologischer Überblick über das Leben des Propheten Muhammad ﷺ, von Mekka bis Medina.', 'Published', [
    section('Allgemeines', '', 0),
    section('Mekkanische Zeit', 'Kindheit, Offenbarung und erste Gemeinde.', 1),
  ], 'S1RA7MKA');
  const arabisch = course('Arabisch Grundkurs', 'Lesen und Schreiben lernen, erste Vokabeln und einfache Sätze.', 'Draft', [section('Allgemeines', '', 0)], null);
  const usul = course('Usul al-Fiqh', 'Grundlagen der Rechtsmethodik: Quellen, Begriffe und Herleitung von Urteilen.', 'Published', [
    section('Allgemeines', 'Ablauf und Literatur.', 0, true, [material('Text', 'Literatur', 0, { body: 'Wir lesen gemeinsam ausgewählte Kapitel. Die Kopien gibt es beim ersten Treffen.' })]),
    section('Die Quellen', 'Koran, Sunna, Idschma und Qiyas.', 1),
  ], null, 'Circles', [brothers, youngBrothers]);
  const crown = course('Die Krone der Braut', 'Lesekreis für Schwestern zum Buch „Die Krone der Braut“.', 'Published', [
    section('Allgemeines', 'Termine und Leseplan.', 0, true, [material('Text', 'Leseplan', 0, { body: '**Bis zum nächsten Treffen:** Kapitel 1 und 2 lesen und Fragen notieren.' })]),
  ], null, 'Circles', [sisters]);
  const ulum = course('Offenbarungswissenschaften', 'Einführung in die Wissenschaften des Korans (Ulum al-Quran): Offenbarung, Sammlung und Anlässe.', 'Published', [
    section('Allgemeines', '', 0),
  ], null, 'Circles', [youngBrothers, sisters]);
  const memberships: Membership[] = [
    ...[tajwid, sira, arabisch, usul, crown, ulum].map((c) => ({ courseId: c.id, userId: teacher.id, role: 'Teacher' as const, joinedAt: t })),
    { courseId: tajwid.id, userId: student.id, role: 'Student', joinedAt: t },
    { courseId: sira.id, userId: student.id, role: 'Student', joinedAt: t },
    ...others.map((o) => ({ courseId: tajwid.id, userId: o.id, role: 'Student' as const, joinedAt: t })),
  ];
  return {
    users: [admin, teacher, student, ...others],
    courses: [tajwid, sira, arabisch, usul, crown, ulum],
    members: memberships,
    circles: [brothers, youngBrothers, sisters],
    communityCode: PREVIEW_COMMUNITY_CODE,
  };
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

let state: State | null = null;
function db(): State {
  if (state) return state;
  const raw = storage()?.getItem(STORAGE_KEY);
  state = raw ? (JSON.parse(raw) as State) : seed();
  // Sofort speichern, damit IDs (und damit Anmeldungen) ein Neuladen überstehen.
  if (!raw) storage()?.setItem(STORAGE_KEY, JSON.stringify(state));
  return state;
}
function save() {
  storage()?.setItem(STORAGE_KEY, JSON.stringify(db()));
}

/** Für Tests: frischer Datenbestand. */
export function resetPreview() {
  state = seed();
  storage()?.removeItem(STORAGE_KEY);
}

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const problem = (status: number, detail: string) => json(status, { status, detail });
const publicUser = ({ password: _password, ...u }: StoredUser): User => u;
const publicMaterial = ({ fileUrl: _fileUrl, ...m }: StoredMaterial): Material => m;
const forbidden = () => problem(403, 'Dafür fehlt dir die Berechtigung.');
const conflict = () => problem(409, 'Der Eintrag wurde inzwischen geändert. Bitte neu laden.');

function tokenFor(u: StoredUser) {
  return { token: `vorschau.${u.id}`, expiresAt: new Date(Date.now() + 12 * 3600_000).toISOString(), user: publicUser(u) };
}

function currentUser(headers: Record<string, string>): StoredUser | null {
  const id = (headers.Authorization ?? '').replace('Bearer vorschau.', '');
  const u = db().users.find((x) => x.id === id);
  return u && !u.disabled ? u : null;
}

function membership(courseId: string, userId: string) {
  return db().members.find((m) => m.courseId === courseId && m.userId === userId)?.role ?? null;
}

/** Erreicht der Kurs das Konto über seine Zielgruppe? Wie CourseAccess.Reaches im Backend. */
function reachesUser(c: StoredCourse, u: StoredUser) {
  return rules.reaches(c.audience, u.circleStatus, !!u.circleId && c.circleIds.includes(u.circleId));
}

function canSee(c: StoredCourse, u: StoredUser) {
  return rules.canView(u.role, membership(c.id, u.id), c.status, reachesUser(c, u));
}

function circleRefs(ids: string[]): CircleRef[] {
  return db().circles.filter((x) => ids.includes(x.id)).sort((a, b) => a.position - b.position).map((x) => ({ id: x.id, name: x.name }));
}

function detail(c: StoredCourse, u: StoredUser): CourseDetail {
  const mine = membership(c.id, u.id);
  const manage = rules.canManage(u.role, mine);
  const members = db().members.filter((m) => m.courseId === c.id);
  const { circleIds, ...rest } = c;
  return {
    ...rest,
    circles: circleRefs(circleIds),
    myRole: mine,
    enrollmentKey: manage ? c.enrollmentKey : null,
    teachers: members.filter((m) => m.role === 'Teacher').map((m) => db().users.find((x) => x.id === m.userId)?.displayName ?? '').sort(),
    studentCount: members.filter((m) => m.role === 'Student').length,
    permissions: { canManage: manage, canEditContent: rules.canEditContent(u.role, mine, c.status), canDelete: rules.canDelete(u.role, mine, c.status), canCopy: rules.canCopy(u.role, mine) },
    sections: [...c.sections]
      .sort((a, b) => a.position - b.position)
      .filter((s) => rules.canSeeSection(manage, s.visible))
      .map((s) => ({ ...s, materials: [...s.materials].sort((a, b) => a.position - b.position).map(publicMaterial) })),
  };
}

function summary(c: StoredCourse, u: StoredUser): CourseSummary {
  const d = detail(c, u);
  return {
    id: d.id, title: d.title, description: d.description, status: d.status, myRole: d.myRole, teachers: d.teachers, studentCount: d.studentCount,
    sectionCount: d.sections.length, updatedAt: d.updatedAt, audience: d.audience, circles: d.circles,
  };
}

/** Zielgruppe prüfen wie im Backend; gibt Fehler oder die Kreis-IDs zurück. */
function audienceOf(body: Record<string, unknown>, fallback: { audience: CourseAudience; circleIds: string[] }): { error: Response } | { audience: CourseAudience; circleIds: string[] } {
  if (body.audience === undefined || body.audience === null) return fallback;
  const audience = body.audience as CourseAudience;
  if (!['Enrolled', 'Community', 'Circles'].includes(audience)) return { error: problem(400, 'Unbekannte Zielgruppe.') };
  if (audience !== 'Circles') return { audience, circleIds: [] };
  const ids = [...new Set((body.circleIds as string[] | undefined) ?? [])];
  if (ids.length === 0) return { error: problem(400, 'Bitte mindestens einen Kreis auswählen.') };
  if (!ids.every((id) => db().circles.some((x) => x.id === id))) return { error: problem(400, 'Mindestens ein Kreis existiert nicht mehr. Bitte neu auswählen.') };
  return { audience, circleIds: ids };
}

function touch(c: StoredCourse) {
  c.updatedAt = now();
  c.version = version();
}

/** Hochgeladene Datei aus einem Formular (Browser: Blob, App: lokale Adresse). */
type FormFile = { name: string; size: number; url: string };
type Ctx = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown>; headers: Record<string, string>; file?: FormFile };
type Handler = (ctx: Ctx, params: string[]) => Response;

const routes: [string, RegExp, Handler][] = [];
const route = (method: string, pattern: string, handler: Handler) => routes.push([method, new RegExp('^' + pattern.replace(/:id/g, '([^/]+)') + '$'), handler]);

// ---------- Anmeldung ----------
route('POST', '/auth/login', ({ body }) => {
  const u = db().users.find((x) => x.username === normalizeUsername(String(body.username ?? '')));
  if (!u || u.password !== body.password) return problem(401, 'Benutzername oder Passwort ist falsch.');
  if (u.disabled) return problem(403, 'Dieses Konto ist gesperrt. Bitte wende dich an die Verwaltung.');
  return json(200, tokenFor(u));
});
route('POST', '/auth/register', ({ body }) => {
  const username = normalizeUsername(String(body.username ?? ''));
  const error = usernameError(username) ?? displayNameError(String(body.displayName ?? '')) ?? passwordError(String(body.password ?? ''));
  if (error) return problem(400, error);
  if (String(body.communityCode ?? '').trim() !== db().communityCode) return problem(400, 'Der Gemeinschaftscode stimmt nicht. Du erhältst ihn von deiner Lehrkraft.');
  if (db().users.some((x) => x.username === username)) return problem(409, 'Dieser Benutzername ist schon vergeben.');
  const circleId = (body.circleId as string | null | undefined) ?? null;
  if (circleId && !db().circles.some((x) => x.id === circleId)) return problem(400, 'Diesen Kreis gibt es nicht (mehr). Bitte neu auswählen.');
  const u: StoredUser = {
    id: uid(), username, displayName: String(body.displayName).trim(), role: 'Student', disabled: false, mustChangePassword: false, createdAt: now(), password: String(body.password),
    circleId, circleStatus: circleId ? 'Pending' : 'None',
  };
  db().users.push(u);
  save();
  return json(201, tokenFor(u));
});
route('GET', '/auth/username-available', ({ query }) => {
  const username = normalizeUsername(query.get('username') ?? '');
  const error = usernameError(username);
  if (error) return json(200, { available: false, reason: error });
  const taken = db().users.some((x) => x.username === username);
  return json(200, { available: !taken, reason: taken ? 'Dieser Benutzername ist schon vergeben.' : null });
});

// ---------- Ab hier angemeldet ----------
const signedIn = (handler: (ctx: Ctx, params: string[], u: StoredUser) => Response): Handler => (ctx, params) => {
  const u = currentUser(ctx.headers);
  return u ? handler(ctx, params, u) : problem(401, 'Deine Anmeldung ist abgelaufen. Bitte erneut anmelden.');
};
const adminOnly = (handler: (ctx: Ctx, params: string[], u: StoredUser) => Response) =>
  signedIn((ctx, params, u) => (u.role === 'Admin' ? handler(ctx, params, u) : problem(403, 'Dafür fehlt dir die Berechtigung.')));

route('GET', '/me', signedIn((_c, _p, u) => json(200, publicUser(u))));
route('PUT', '/me', signedIn(({ body }, _p, u) => {
  const error = displayNameError(String(body.displayName ?? ''));
  if (error) return problem(400, error);
  u.displayName = String(body.displayName).trim();
  save();
  return json(200, publicUser(u));
}));
route('PUT', '/me/password', signedIn(({ body }, _p, u) => {
  if (body.currentPassword !== u.password) return problem(400, 'Das aktuelle Passwort stimmt nicht.');
  const error = passwordError(String(body.newPassword ?? ''));
  if (error) return problem(400, error);
  u.password = String(body.newPassword);
  u.mustChangePassword = false;
  save();
  return json(200, tokenFor(u));
}));

route('PUT', '/me/circle', signedIn(({ body }, _p, u) => {
  const circleId = (body.circleId as string | null | undefined) ?? null;
  if (circleId === u.circleId) return json(200, publicUser(u));
  if (circleId && !db().circles.some((x) => x.id === circleId)) return problem(400, 'Diesen Kreis gibt es nicht (mehr). Bitte neu auswählen.');
  u.circleId = circleId;
  u.circleStatus = circleId ? 'Pending' : 'None';
  save();
  return json(200, publicUser(u));
}));

// ---------- Kreise ----------
const sortedCircles = () => [...db().circles].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name));
const teacherOnly = (handler: (ctx: Ctx, params: string[], u: StoredUser) => Response) =>
  signedIn((ctx, params, u) => (rules.canAssignCircles(u.role) ? handler(ctx, params, u) : forbidden()));
const circleMember = (x: StoredUser): CircleMember => ({ userId: x.id, username: x.username, displayName: x.displayName, role: x.role, status: x.circleStatus });

route('GET', '/circles', () => json(200, sortedCircles()));
route('GET', '/circles/overview', teacherOnly(() => json(200, sortedCircles().map((c) => ({
  ...c,
  memberCount: db().users.filter((x) => x.circleId === c.id && x.circleStatus === 'Confirmed').length,
  pendingCount: db().users.filter((x) => x.circleId === c.id && x.circleStatus === 'Pending').length,
  courseCount: db().courses.filter((x) => x.circleIds.includes(c.id)).length,
})))));
route('POST', '/circles', teacherOnly(({ body }, _p, u) => {
  if (!rules.canManageCircles(u.role)) return problem(403, 'Kreise legt die Verwaltung an.');
  const name = String(body.name ?? '').trim();
  const error = circleNameError(name);
  if (error) return problem(400, error);
  if (db().circles.some((x) => x.name === name)) return problem(409, 'Einen Kreis mit diesem Namen gibt es schon.');
  const c: Circle = { id: uid(), name, description: String(body.description ?? '').trim(), position: Math.max(-1, ...db().circles.map((x) => x.position)) + 1 };
  db().circles.push(c);
  save();
  return json(201, c);
}));
route('PUT', '/circles/:id', teacherOnly(({ body }, params, u) => {
  if (!rules.canManageCircles(u.role)) return problem(403, 'Kreise ändert die Verwaltung.');
  const c = db().circles.find((x) => x.id === params[0]);
  if (!c) return problem(404, 'Kreis nicht gefunden.');
  const name = String(body.name ?? '').trim();
  const error = circleNameError(name);
  if (error) return problem(400, error);
  if (db().circles.some((x) => x.name === name && x.id !== c.id)) return problem(409, 'Einen Kreis mit diesem Namen gibt es schon.');
  c.name = name;
  c.description = String(body.description ?? '').trim();
  save();
  return json(200, c);
}));
route('DELETE', '/circles/:id', teacherOnly((_ctx, params, u) => {
  if (!rules.canManageCircles(u.role)) return problem(403, 'Kreise löscht die Verwaltung.');
  const c = db().circles.find((x) => x.id === params[0]);
  if (!c) return problem(404, 'Kreis nicht gefunden.');
  if (db().users.some((x) => x.circleId === c.id) || db().courses.some((x) => x.circleIds.includes(c.id))) return problem(400, 'Der Kreis hat noch Mitglieder oder Kurse. Bitte zuerst alle verschieben.');
  db().circles = db().circles.filter((x) => x !== c);
  save();
  return json(204);
}));
route('GET', '/circles/:id/members', teacherOnly((_ctx, params) => {
  if (!db().circles.some((x) => x.id === params[0])) return problem(404, 'Kreis nicht gefunden.');
  const order = { Pending: 0, Confirmed: 1, None: 2 } as const;
  return json(200, db().users.filter((x) => x.circleId === params[0]).sort((a, b) => order[a.circleStatus] - order[b.circleStatus] || a.displayName.localeCompare(b.displayName)).map(circleMember));
}));
route('POST', '/circles/:id/members', teacherOnly(({ body }, params) => {
  if (!db().circles.some((x) => x.id === params[0])) return problem(404, 'Kreis nicht gefunden.');
  const target = db().users.find((x) => x.username === normalizeUsername(String(body.username ?? '')) && !x.disabled);
  if (!target) return problem(400, 'Kein aktives Konto mit diesem Benutzernamen gefunden.');
  target.circleId = params[0] ?? null;
  target.circleStatus = 'Confirmed';
  save();
  return json(200, circleMember(target));
}));
route('POST', '/circles/:id/members/:id/confirm', teacherOnly((_ctx, params) => {
  const target = db().users.find((x) => x.id === params[1] && x.circleId === params[0]);
  if (!target) return problem(404, 'Diese Person hat diesen Kreis nicht gewählt.');
  target.circleStatus = 'Confirmed';
  save();
  return json(200, circleMember(target));
}));
route('DELETE', '/circles/:id/members/:id', teacherOnly((_ctx, params) => {
  const target = db().users.find((x) => x.id === params[1] && x.circleId === params[0]);
  if (!target) return problem(404, 'Diese Person ist nicht in diesem Kreis.');
  target.circleId = null;
  target.circleStatus = 'None';
  save();
  return json(204);
}));

/** Kurs laden, nur wenn sichtbar (sonst 404 wie im Backend). */
const withCourse = (handler: (ctx: Ctx, c: StoredCourse, u: StoredUser, params: string[]) => Response, allowMemberWithoutView = false) =>
  signedIn((ctx, params, u) => {
    const c = db().courses.find((x) => x.id === params[0]);
    const mine = c ? membership(c.id, u.id) : null;
    // Austreten geht auch aus Kursen, die wieder Entwurf sind (wie im Backend).
    if (!c || !(canSee(c, u) || (allowMemberWithoutView && mine !== null && params[1] === u.id))) return problem(404, 'Kurs nicht gefunden.');
    return handler(ctx, c, u, params);
  });
const requireEdit = (c: StoredCourse, u: StoredUser) => rules.canEditContent(u.role, membership(c.id, u.id), c.status);
const versionOk = (ctx: Ctx, v: string) => !ctx.headers['If-Match'] || ctx.headers['If-Match'] === v;

route('GET', '/courses', signedIn(({ query }, _p, u) => {
  const all = query.get('scope') === 'all' && u.role === 'Admin';
  const search = (query.get('search') ?? '').trim().toLowerCase();
  const status = query.get('status');
  // Gleiche Regel wie im Backend: eigene Kurse plus veröffentlichte Kurse der eigenen Zielgruppe.
  let list = db().courses.filter((c) => {
    const m = membership(c.id, u.id);
    return all || m === 'Teacher' || (m === 'Student' && c.status !== 'Draft') || (c.status === 'Published' && reachesUser(c, u));
  });
  if (status) list = list.filter((c) => c.status === status);
  if (search) list = list.filter((c) => c.title.toLowerCase().includes(search) || c.description.toLowerCase().includes(search));
  list.sort((a, b) => Number(a.status === 'Archived') - Number(b.status === 'Archived') || b.updatedAt.localeCompare(a.updatedAt));
  const page = Math.max(1, Number(query.get('page') ?? 1));
  const size = Math.min(100, Math.max(1, Number(query.get('pageSize') ?? 20)));
  return json(200, { items: list.slice((page - 1) * size, page * size).map((c) => summary(c, u)), total: list.length, page, pageSize: size });
}));
route('POST', '/courses', signedIn(({ body }, _p, u) => {
  if (!rules.canCreateCourse(u.role)) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  const error = courseTitleError(String(body.title ?? ''));
  if (error) return problem(400, error);
  const target = audienceOf(body, { audience: 'Enrolled', circleIds: [] });
  if ('error' in target) return target.error;
  const t = now();
  const c: StoredCourse = {
    id: uid(), title: String(body.title).trim(), description: String(body.description ?? '').trim(), status: 'Draft', enrollmentKey: null, createdAt: t, updatedAt: t, version: version(),
    sections: [{ id: uid(), title: 'Allgemeines', summary: '', position: 0, visible: true, version: version(), materials: [] }],
    audience: target.audience, circleIds: target.circleIds,
  };
  db().courses.push(c);
  db().members.push({ courseId: c.id, userId: u.id, role: 'Teacher', joinedAt: t });
  save();
  return json(201, detail(c, u));
}));
route('GET', '/courses/:id', withCourse((_ctx, c, u) => json(200, detail(c, u))));
route('PUT', '/courses/:id', withCourse((ctx, c, u) => {
  if (!requireEdit(c, u)) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  if (!versionOk(ctx, c.version)) return problem(409, 'Der Eintrag wurde inzwischen geändert. Bitte neu laden.');
  const error = courseTitleError(String(ctx.body.title ?? ''));
  if (error) return problem(400, error);
  const target = audienceOf(ctx.body, { audience: c.audience, circleIds: c.circleIds });
  if ('error' in target) return target.error;
  c.audience = target.audience;
  c.circleIds = target.circleIds;
  c.title = String(ctx.body.title).trim();
  c.description = String(ctx.body.description ?? '').trim();
  touch(c);
  save();
  return json(200, detail(c, u));
}));
route('POST', '/courses/:id/status', withCourse((ctx, c, u) => {
  if (!rules.canManage(u.role, membership(c.id, u.id))) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  if (!versionOk(ctx, c.version)) return problem(409, 'Der Eintrag wurde inzwischen geändert. Bitte neu laden.');
  const to = ctx.body.status as CourseStatus;
  if (!rules.isAllowedTransition(c.status, to)) return problem(400, 'Dieser Statuswechsel ist nicht möglich.');
  c.status = to;
  touch(c);
  save();
  return json(200, detail(c, u));
}));
route('DELETE', '/courses/:id', withCourse((ctx, c, u) => {
  if (!rules.canManage(u.role, membership(c.id, u.id))) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  if (!rules.canDelete(u.role, membership(c.id, u.id), c.status)) return problem(400, 'Veröffentlichte Kurse bitte zuerst archivieren. Löschen geht nur bei Entwürfen und archivierten Kursen.');
  if (!versionOk(ctx, c.version)) return problem(409, 'Der Eintrag wurde inzwischen geändert. Bitte neu laden.');
  db().courses = db().courses.filter((x) => x.id !== c.id);
  db().members = db().members.filter((m) => m.courseId !== c.id);
  save();
  return json(204);
}));
route('POST', '/courses/:id/copy', withCourse(({ body }, c, u) => {
  if (!rules.canCopy(u.role, membership(c.id, u.id))) return forbidden();
  const suffix = ' (Kopie)';
  const title = String(body.title ?? '').trim() || c.title.slice(0, 120 - suffix.length).trimEnd() + suffix;
  const error = courseTitleError(title);
  if (error) return problem(400, error);
  const target = audienceOf(body, { audience: c.audience, circleIds: c.circleIds });
  if ('error' in target) return target.error;
  const t = now();
  const copy: StoredCourse = {
    id: uid(), title, description: c.description, status: 'Draft', enrollmentKey: null, createdAt: t, updatedAt: t, version: version(),
    audience: target.audience, circleIds: target.circleIds,
    sections: c.sections.map((s) => ({ ...s, id: uid(), version: version(), materials: s.materials.map((m) => ({ ...m, id: uid(), version: version(), updatedAt: t })) })),
  };
  db().courses.push(copy);
  db().members.push({ courseId: copy.id, userId: u.id, role: 'Teacher', joinedAt: t });
  save();
  return json(201, detail(copy, u));
}));
route('POST', '/courses/:id/enrollment-key', withCourse((_ctx, c, u) => {
  if (!requireEdit(c, u)) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  c.enrollmentKey = Array.from({ length: 8 }, () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
  touch(c);
  save();
  return json(200, { enrollmentKey: c.enrollmentKey });
}));
route('DELETE', '/courses/:id/enrollment-key', withCourse((_ctx, c, u) => {
  if (!rules.canManage(u.role, membership(c.id, u.id))) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  c.enrollmentKey = null;
  touch(c);
  save();
  return json(200, { enrollmentKey: null });
}));
route('POST', '/enrollments', signedIn(({ body }, _p, u) => {
  const key = normalizeEnrollmentKey(String(body.key ?? ''));
  const c = db().courses.find((x) => x.enrollmentKey === key);
  if (!c || !rules.canSelfEnroll(c.status)) return problem(400, 'Zu diesem Schlüssel gibt es keinen offenen Kurs. Bitte prüfe die Eingabe.');
  if (!membership(c.id, u.id)) db().members.push({ courseId: c.id, userId: u.id, role: 'Student', joinedAt: now() });
  save();
  return json(200, { courseId: c.id, title: c.title });
}));
route('GET', '/courses/:id/members', withCourse((_ctx, c, u) => {
  const manage = rules.canManage(u.role, membership(c.id, u.id));
  const list: Member[] = db().members
    .filter((m) => m.courseId === c.id && (manage || m.role === 'Teacher' || m.userId === u.id))
    .map((m) => {
      const x = db().users.find((y) => y.id === m.userId)!;
      return { userId: m.userId, username: x.username, displayName: x.displayName, role: m.role, joinedAt: m.joinedAt };
    })
    .sort((a, b) => (a.role === b.role ? a.displayName.localeCompare(b.displayName) : a.role === 'Teacher' ? -1 : 1));
  return json(200, list);
}));
route('POST', '/courses/:id/members', withCourse(({ body }, c, u) => {
  if (!requireEdit(c, u)) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  const target = db().users.find((x) => x.username === normalizeUsername(String(body.username ?? '')) && !x.disabled);
  if (!target) return problem(400, 'Kein aktives Konto mit diesem Benutzernamen gefunden.');
  const role = body.role as CourseRole;
  if (role === 'Teacher' && target.role === 'Student') return problem(400, 'Nur Konten mit der Rolle Lehrkraft können einen Kurs leiten.');
  const existing = db().members.find((m) => m.courseId === c.id && m.userId === target.id);
  const lastTeacher = existing?.role === 'Teacher' && role === 'Student' && db().members.filter((x) => x.courseId === c.id && x.role === 'Teacher').length === 1;
  if (lastTeacher) return problem(400, 'Ein Kurs braucht mindestens eine Lehrkraft.');
  if (existing) existing.role = role;
  else db().members.push({ courseId: c.id, userId: target.id, role, joinedAt: now() });
  save();
  return json(200, { userId: target.id, username: target.username, displayName: target.displayName, role, joinedAt: now() });
}));
route('DELETE', '/courses/:id/members/:id', withCourse((_ctx, c, u, params) => {
  const userId = params[1];
  if (userId !== u.id && !rules.canManage(u.role, membership(c.id, u.id))) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  const m = db().members.find((x) => x.courseId === c.id && x.userId === userId);
  if (!m) return problem(404, 'Diese Person ist nicht im Kurs.');
  if (m.role === 'Teacher' && db().members.filter((x) => x.courseId === c.id && x.role === 'Teacher').length === 1) return problem(400, 'Ein Kurs braucht mindestens eine Lehrkraft.');
  db().members = db().members.filter((x) => x !== m);
  save();
  return json(204);
}, true));
route('POST', '/courses/:id/sections', withCourse(({ body }, c, u) => {
  if (!requireEdit(c, u)) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  const error = sectionTitleError(String(body.title ?? ''));
  if (error) return problem(400, error);
  const s: StoredSection = { id: uid(), title: String(body.title).trim(), summary: String(body.summary ?? '').trim(), position: Math.max(-1, ...c.sections.map((x) => x.position)) + 1, visible: body.visible !== false, version: version(), materials: [] };
  c.sections.push(s);
  touch(c);
  save();
  return json(201, { ...s, materials: [] });
}));
route('PUT', '/courses/:id/sections/order', withCourse(({ body }, c, u) => {
  if (!requireEdit(c, u)) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  const ids = (body.sectionIds as string[] | undefined) ?? [];
  if (ids.length !== c.sections.length || !c.sections.every((s) => ids.includes(s.id))) return problem(409, 'Die Abschnitte haben sich inzwischen geändert. Bitte neu laden.');
  ids.forEach((id, i) => {
    const s = c.sections.find((x) => x.id === id)!;
    s.position = i;
  });
  touch(c);
  save();
  return json(200, [...c.sections].sort((a, b) => a.position - b.position).map((x) => ({ ...x, materials: x.materials.map(publicMaterial) })));
}));
route('PUT', '/courses/:id/sections/:id', withCourse((ctx, c, u, params) => {
  if (!requireEdit(c, u)) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  const s = c.sections.find((x) => x.id === params[1]);
  if (!s) return problem(404, 'Abschnitt nicht gefunden.');
  if (!versionOk(ctx, s.version)) return problem(409, 'Der Eintrag wurde inzwischen geändert. Bitte neu laden.');
  if (ctx.body.title !== undefined) {
    const error = sectionTitleError(String(ctx.body.title));
    if (error) return problem(400, error);
    s.title = String(ctx.body.title).trim();
  }
  if (ctx.body.summary !== undefined) s.summary = String(ctx.body.summary).trim();
  if (typeof ctx.body.visible === 'boolean') s.visible = ctx.body.visible;
  s.version = version();
  touch(c);
  save();
  return json(200, { ...s, materials: s.materials.map(publicMaterial) });
}));
route('DELETE', '/courses/:id/sections/:id', withCourse((_ctx, c, u, params) => {
  if (!requireEdit(c, u)) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  c.sections = c.sections.filter((x) => x.id !== params[1]);
  touch(c);
  save();
  return json(204);
}));

// ---------- Material ----------
/** Abschnitt laden, nur wenn Kurs und Abschnitt sichtbar sind; zum Ändern zusätzlich Bearbeitungsrecht. */
const withSection = (handler: (ctx: Ctx, c: StoredCourse, s: StoredSection, u: StoredUser, params: string[]) => Response, forEdit = true) =>
  withCourse((ctx, c, u, params) => {
    if (forEdit && !requireEdit(c, u)) return forbidden();
    const s = c.sections.find((x) => x.id === params[1]);
    if (!s || !rules.canSeeSection(rules.canManage(u.role, membership(c.id, u.id)), s.visible)) return problem(404, 'Abschnitt nicht gefunden.');
    return handler(ctx, c, s, u, params);
  });
const nextPosition = (s: StoredSection) => Math.max(-1, ...s.materials.map((x) => x.position)) + 1;

route('POST', '/courses/:id/sections/:id/materials', withSection(({ body }, c, s) => {
  const kind = (body.kind as MaterialKind | undefined) ?? 'Text';
  if (kind === 'File') return problem(400, 'Dateien bitte über den Datei-Upload hinzufügen.');
  if (kind !== 'Text' && kind !== 'Link') return problem(400, 'Unbekannte Materialart.');
  const title = String(body.title ?? '');
  const error = materialTitleError(title) ?? (kind === 'Text' ? materialBodyError(String(body.body ?? '')) : urlError(String(body.url ?? '')));
  if (error) return problem(400, error);
  const m: StoredMaterial = {
    id: uid(), kind, title: title.trim(), body: kind === 'Text' ? String(body.body).trim() : null, url: kind === 'Link' ? String(body.url).trim() : null,
    fileName: null, contentType: null, size: null, position: nextPosition(s), updatedAt: now(), version: version(),
  };
  s.materials.push(m);
  touch(c);
  save();
  return json(201, publicMaterial(m));
}));
route('POST', '/courses/:id/sections/:id/materials/files', withSection((ctx, c, s) => {
  if (!ctx.file) return problem(400, 'Bitte eine Datei auswählen.');
  const error = fileError(ctx.file.name, ctx.file.size);
  if (error) return problem(400, error);
  const title = String(ctx.body.title ?? '').trim() || ctx.file.name.replace(/\.[^.]+$/, '');
  const titleError = materialTitleError(title);
  if (titleError) return problem(400, titleError);
  const m: StoredMaterial = {
    id: uid(), kind: 'File', title, body: null, url: null, fileName: ctx.file.name, contentType: contentTypeFor(ctx.file.name) ?? null, size: ctx.file.size,
    position: nextPosition(s), updatedAt: now(), version: version(), fileUrl: ctx.file.url,
  };
  s.materials.push(m);
  touch(c);
  save();
  return json(201, publicMaterial(m));
}));
route('PUT', '/courses/:id/sections/:id/materials/order', withSection(({ body }, c, s) => {
  const ids = (body.materialIds as string[] | undefined) ?? [];
  if (ids.length !== s.materials.length || !s.materials.every((m) => ids.includes(m.id))) return problem(409, 'Das Material hat sich inzwischen geändert. Bitte neu laden.');
  ids.forEach((id, i) => {
    const m = s.materials.find((x) => x.id === id)!;
    m.position = i;
  });
  touch(c);
  save();
  return json(200, [...s.materials].sort((a, b) => a.position - b.position).map(publicMaterial));
}));
route('PUT', '/courses/:id/sections/:id/materials/:id', withSection((ctx, c, s, _u, params) => {
  const m = s.materials.find((x) => x.id === params[2]);
  if (!m) return problem(404, 'Material nicht gefunden.');
  if (!versionOk(ctx, m.version)) return conflict();
  if (ctx.body.kind && ctx.body.kind !== m.kind) return problem(400, 'Die Art eines Materials lässt sich nicht ändern.');
  const title = String(ctx.body.title ?? '');
  const error = materialTitleError(title) ?? (m.kind === 'Text' ? materialBodyError(String(ctx.body.body ?? '')) : m.kind === 'Link' ? urlError(String(ctx.body.url ?? '')) : undefined);
  if (error) return problem(400, error);
  m.title = title.trim();
  if (m.kind === 'Text') m.body = String(ctx.body.body).trim();
  if (m.kind === 'Link') m.url = String(ctx.body.url).trim();
  m.updatedAt = now();
  m.version = version();
  touch(c);
  save();
  return json(200, publicMaterial(m));
}));
route('DELETE', '/courses/:id/sections/:id/materials/:id', withSection((_ctx, c, s, _u, params) => {
  if (!s.materials.some((x) => x.id === params[2])) return problem(404, 'Material nicht gefunden.');
  s.materials = s.materials.filter((x) => x.id !== params[2]);
  touch(c);
  save();
  return json(204);
}));
route('GET', '/courses/:id/sections/:id/materials/:id/link', withSection((_ctx, _c, s, _u, params) => {
  const m = s.materials.find((x) => x.id === params[2] && x.kind === 'File');
  if (!m) return problem(404, 'Material nicht gefunden.');
  // Dateien liegen in der Vorschau nur im Speicher dieses Geräts; nach dem Neuladen sind sie weg.
  if (!m.fileUrl) return problem(404, 'Die Datei ist in der Vorschau nicht mehr verfügbar. Bitte erneut hochladen.');
  return json(200, { url: m.fileUrl, expiresAt: new Date(Date.now() + 600_000).toISOString() });
}, false));

// ---------- Verwaltung ----------
route('GET', '/admin/users', adminOnly(({ query }) => {
  const search = (query.get('search') ?? '').trim().toLowerCase();
  const role = query.get('role');
  const list = db().users
    .filter((x) => (!search || x.username.includes(search) || x.displayName.toLowerCase().includes(search)) && (!role || x.role === role))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));
  const page = Math.max(1, Number(query.get('page') ?? 1));
  const size = Math.min(100, Math.max(1, Number(query.get('pageSize') ?? 20)));
  return json(200, { items: list.slice((page - 1) * size, page * size).map(publicUser), total: list.length, page, pageSize: size });
}));
route('POST', '/admin/users', adminOnly(({ body }) => {
  const username = normalizeUsername(String(body.username ?? ''));
  const error = usernameError(username) ?? displayNameError(String(body.displayName ?? ''));
  if (error) return problem(400, error);
  if (db().users.some((x) => x.username === username)) return problem(409, 'Dieser Benutzername ist schon vergeben.');
  const u: StoredUser = {
    id: uid(), username, displayName: String(body.displayName).trim(), role: body.role as UserRole, disabled: false, mustChangePassword: true, createdAt: now(), password: PREVIEW_PASSWORD,
    circleId: null, circleStatus: 'None',
  };
  db().users.push(u);
  save();
  return json(201, { user: publicUser(u), temporaryPassword: PREVIEW_PASSWORD });
}));
route('PATCH', '/admin/users/:id', adminOnly(({ body }, params, me) => {
  const u = db().users.find((x) => x.id === params[0]);
  if (!u) return problem(404, 'Konto nicht gefunden.');
  if (u.id === me.id && ((body.role && body.role !== 'Admin') || body.disabled === true)) return problem(400, 'Du kannst dir die Admin-Rolle nicht selbst entziehen oder dich selbst sperren.');
  // Wie im Backend: erst prüfen, dann ändern; kein Kurs darf ohne Lehrkraft bleiben.
  if (body.role !== undefined && !['Admin', 'Teacher', 'Student'].includes(String(body.role))) return problem(400, 'Unbekannte Rolle.');
  if (body.displayName !== undefined) {
    const error = displayNameError(String(body.displayName ?? ''));
    if (error) return problem(400, error);
  }
  if (body.role === 'Student' && u.role !== 'Student') {
    const teaching = db().members.filter((m) => m.userId === u.id && m.role === 'Teacher');
    const orphaned = teaching.filter((t) => db().members.filter((m) => m.courseId === t.courseId && m.role === 'Teacher').length === 1).length;
    if (orphaned > 0) return problem(400, `${orphaned} Kurs(e) hätten dann keine Lehrkraft mehr. Bitte dort zuerst eine andere Lehrkraft eintragen.`);
    teaching.forEach((m) => (m.role = 'Student'));
  }
  if (body.role) u.role = body.role as UserRole;
  if (typeof body.disabled === 'boolean') u.disabled = body.disabled;
  if (body.displayName !== undefined) u.displayName = String(body.displayName).trim();
  save();
  return json(200, publicUser(u));
}));
route('POST', '/admin/users/:id/reset-password', adminOnly((_c, params) => {
  const u = db().users.find((x) => x.id === params[0]);
  if (!u) return problem(404, 'Konto nicht gefunden.');
  u.password = PREVIEW_PASSWORD;
  u.mustChangePassword = true;
  save();
  return json(200, { user: publicUser(u), temporaryPassword: PREVIEW_PASSWORD });
}));
route('GET', '/admin/community-code', adminOnly(() => json(200, { code: db().communityCode })));
route('PUT', '/admin/community-code', adminOnly(({ body }) => {
  const code = body.code == null ? String(Math.floor(Math.random() * 10000)).padStart(4, '0') : String(body.code);
  if (!isCommunityCode(code)) return problem(400, 'Der Code besteht aus genau vier Ziffern.');
  db().communityCode = code;
  save();
  return json(200, { code });
}));

/** fetch-Ersatz: leitet /api/v1/... an die Handler oben weiter (mit kurzer künstlicher Latenz). */
/** Nur für Tests: künstliche Antwortzeit, um Ladezustände sichtbar zu machen (null = Standard). */
let latency: number | null = null;
export function setPreviewLatency(ms: number | null) {
  latency = ms;
}

export async function previewFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input);
  const path = url.pathname.replace(/^\/api\/v1/, '').replace(/\/$/, '') || '/';
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = (init.headers ?? {}) as Record<string, string>;
  let body: Record<string, unknown> = typeof init.body === 'string' && init.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
  let file: FormFile | undefined;
  if (typeof FormData !== 'undefined' && init.body instanceof FormData) ({ body, file } = readForm(init.body));
  await new Promise((r) => setTimeout(r, latency ?? (process.env.NODE_ENV === 'test' ? 0 : 150)));
  for (const [m, re, handler] of routes) {
    if (m !== method) continue;
    const match = re.exec(path);
    if (match) return handler({ method, path, query: url.searchParams, body, headers, file }, match.slice(1));
  }
  return problem(404, 'Nicht gefunden.');
}

/** Formular lesen: im Browser mit get(), in React Native über getParts() ({ uri, name, type }). */
function readForm(form: FormData): { body: Record<string, unknown>; file?: FormFile } {
  const rn = form as unknown as { getParts?: () => { fieldName: string; string?: string; uri?: string; name?: string; size?: number }[] };
  if (typeof rn.getParts === 'function') {
    const parts = rn.getParts();
    const f = parts.find((p) => p.fieldName === 'file' && p.uri);
    const title = parts.find((p) => p.fieldName === 'title')?.string;
    // Die Größe kennt nur der Picker; in der Vorschau-App reicht eine Schätzung > 0.
    return { body: { title }, file: f ? { name: f.name ?? 'datei', size: f.size ?? 1, url: f.uri! } : undefined };
  }
  const entry = form.get('file');
  const title = form.get('title');
  const body = { title: typeof title === 'string' ? title : undefined };
  if (!entry || typeof entry === 'string') return { body };
  const blob = entry as Blob & { name?: string };
  const objectUrl = typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : 'about:blank';
  return { body, file: { name: blob.name ?? 'datei', size: blob.size, url: objectUrl } };
}
