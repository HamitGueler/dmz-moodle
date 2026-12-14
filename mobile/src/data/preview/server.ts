import * as rules from '../../domain/rules';
import { normalizeEnrollmentKey, normalizeUsername, courseTitleError, displayNameError, passwordError, sectionTitleError, usernameError, isCommunityCode } from '../../domain/validation';
import type { CourseDetail, CourseRole, CourseStatus, CourseSummary, Member, Section, User, UserRole } from '../types';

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
type StoredCourse = Omit<CourseDetail, 'myRole' | 'teachers' | 'studentCount' | 'permissions' | 'sections'> & { sections: Section[] };
type Membership = { courseId: string; userId: string; role: CourseRole; joinedAt: string };
type State = { users: StoredUser[]; courses: StoredCourse[]; members: Membership[]; communityCode: string };

const STORAGE_KEY = 'dmz-moodle-vorschau-v1';
const now = () => new Date().toISOString();
const uid = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => ((Math.random() * 16) | (c === 'x' ? 0 : 8)).toString(16));
const version = () => `"${uid().replace(/-/g, '')}"`;

function seed(): State {
  const t = now();
  const user = (username: string, displayName: string, role: UserRole): StoredUser => ({
    id: uid(), username, displayName, role, disabled: false, mustChangePassword: false, createdAt: t, password: PREVIEW_PASSWORD,
  });
  const admin = user('admin', 'Admin DMZ', 'Admin');
  const teacher = user('lehrer', 'Ustadh Yusuf', 'Teacher');
  const student = user('schueler', 'Amina Yilmaz', 'Student');
  const others = ['Bilal Kaya', 'Fatima Demir', 'Hamza Öztürk', 'Mariam Ahmadi'].map((n) => user(normalizeUsername(n.split(' ')[0] ?? n), n, 'Student'));
  const section = (title: string, summary: string, position: number, visible = true): Section => ({ id: uid(), title, summary, position, visible, version: version() });
  const course = (title: string, description: string, status: CourseStatus, sections: Section[], key: string | null): StoredCourse => ({
    id: uid(), title, description, status, enrollmentKey: key, createdAt: t, updatedAt: t, version: version(), sections,
  });
  const tajwid = course('Tajwid für Anfänger', 'Die Regeln der Koranrezitation Schritt für Schritt: Aussprache der Buchstaben, Dehnungen und Pausen. Mit Hörbeispielen und Übungen.', 'Published', [
    section('Allgemeines', 'Ablauf, Termine und Ansprechpartner.', 0),
    section('Woche 1: Makharidsch', 'Artikulationsstellen der arabischen Buchstaben.', 1),
    section('Woche 2: Nun Sakina und Tanwin', 'Izhar, Idgham, Iqlab und Ikhfa.', 2),
    section('Woche 3: Madd', 'Natürliche und abgeleitete Dehnungen.', 3, false),
  ], 'K7QM4XPA');
  const sira = course('Sira – Leben des Propheten ﷺ', 'Chronologischer Überblick über das Leben des Propheten Muhammad ﷺ, von Mekka bis Medina.', 'Published', [
    section('Allgemeines', '', 0),
    section('Mekkanische Zeit', 'Kindheit, Offenbarung und erste Gemeinde.', 1),
  ], 'S1RA7MKA');
  const arabisch = course('Arabisch Grundkurs', 'Lesen und Schreiben lernen, erste Vokabeln und einfache Sätze.', 'Draft', [section('Allgemeines', '', 0)], null);
  const memberships: Membership[] = [
    { courseId: tajwid.id, userId: teacher.id, role: 'Teacher', joinedAt: t },
    { courseId: sira.id, userId: teacher.id, role: 'Teacher', joinedAt: t },
    { courseId: arabisch.id, userId: teacher.id, role: 'Teacher', joinedAt: t },
    { courseId: tajwid.id, userId: student.id, role: 'Student', joinedAt: t },
    { courseId: sira.id, userId: student.id, role: 'Student', joinedAt: t },
    ...others.map((o) => ({ courseId: tajwid.id, userId: o.id, role: 'Student' as const, joinedAt: t })),
  ];
  return { users: [admin, teacher, student, ...others], courses: [tajwid, sira, arabisch], members: memberships, communityCode: PREVIEW_COMMUNITY_CODE };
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

function detail(c: StoredCourse, u: StoredUser): CourseDetail {
  const mine = membership(c.id, u.id);
  const manage = rules.canManage(u.role, mine);
  const members = db().members.filter((m) => m.courseId === c.id);
  return {
    ...c,
    myRole: mine,
    enrollmentKey: manage ? c.enrollmentKey : null,
    teachers: members.filter((m) => m.role === 'Teacher').map((m) => db().users.find((x) => x.id === m.userId)?.displayName ?? '').sort(),
    studentCount: members.filter((m) => m.role === 'Student').length,
    permissions: { canManage: manage, canEditContent: rules.canEditContent(u.role, mine, c.status), canDelete: rules.canDelete(u.role, mine, c.status) },
    sections: [...c.sections].sort((a, b) => a.position - b.position).filter((s) => manage || s.visible),
  };
}

function summary(c: StoredCourse, u: StoredUser): CourseSummary {
  const d = detail(c, u);
  return { id: d.id, title: d.title, description: d.description, status: d.status, myRole: d.myRole, teachers: d.teachers, studentCount: d.studentCount, sectionCount: d.sections.length, updatedAt: d.updatedAt };
}

function touch(c: StoredCourse) {
  c.updatedAt = now();
  c.version = version();
}

type Ctx = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown>; headers: Record<string, string> };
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
  const u: StoredUser = { id: uid(), username, displayName: String(body.displayName).trim(), role: 'Student', disabled: false, mustChangePassword: false, createdAt: now(), password: String(body.password) };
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

/** Kurs laden, nur wenn sichtbar (sonst 404 wie im Backend). */
const withCourse = (handler: (ctx: Ctx, c: StoredCourse, u: StoredUser, params: string[]) => Response, allowMemberWithoutView = false) =>
  signedIn((ctx, params, u) => {
    const c = db().courses.find((x) => x.id === params[0]);
    const mine = c ? membership(c.id, u.id) : null;
    // Austreten geht auch aus Kursen, die wieder Entwurf sind (wie im Backend).
    if (!c || !(rules.canView(u.role, mine, c.status) || (allowMemberWithoutView && mine !== null && params[1] === u.id))) return problem(404, 'Kurs nicht gefunden.');
    return handler(ctx, c, u, params);
  });
const requireEdit = (c: StoredCourse, u: StoredUser) => rules.canEditContent(u.role, membership(c.id, u.id), c.status);
const versionOk = (ctx: Ctx, v: string) => !ctx.headers['If-Match'] || ctx.headers['If-Match'] === v;

route('GET', '/courses', signedIn(({ query }, _p, u) => {
  const all = query.get('scope') === 'all' && u.role === 'Admin';
  const search = (query.get('search') ?? '').trim().toLowerCase();
  const status = query.get('status');
  let list = db().courses.filter((c) => {
    const m = membership(c.id, u.id);
    return all || m === 'Teacher' || (m === 'Student' && c.status !== 'Draft');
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
  const t = now();
  const c: StoredCourse = { id: uid(), title: String(body.title).trim(), description: String(body.description ?? '').trim(), status: 'Draft', enrollmentKey: null, createdAt: t, updatedAt: t, version: version(), sections: [{ id: uid(), title: 'Allgemeines', summary: '', position: 0, visible: true, version: version() }] };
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
  const s: Section = { id: uid(), title: String(body.title).trim(), summary: String(body.summary ?? '').trim(), position: Math.max(-1, ...c.sections.map((x) => x.position)) + 1, visible: body.visible !== false, version: version() };
  c.sections.push(s);
  touch(c);
  save();
  return json(201, s);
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
  return json(200, [...c.sections].sort((a, b) => a.position - b.position));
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
  return json(200, s);
}));
route('DELETE', '/courses/:id/sections/:id', withCourse((_ctx, c, u, params) => {
  if (!requireEdit(c, u)) return problem(403, 'Dafür fehlt dir die Berechtigung.');
  c.sections = c.sections.filter((x) => x.id !== params[1]);
  touch(c);
  save();
  return json(204);
}));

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
  const u: StoredUser = { id: uid(), username, displayName: String(body.displayName).trim(), role: body.role as UserRole, disabled: false, mustChangePassword: true, createdAt: now(), password: PREVIEW_PASSWORD };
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
export async function previewFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const url = new URL(input);
  const path = url.pathname.replace(/^\/api\/v1/, '').replace(/\/$/, '') || '/';
  const method = (init.method ?? 'GET').toUpperCase();
  const headers = (init.headers ?? {}) as Record<string, string>;
  const body = typeof init.body === 'string' && init.body ? (JSON.parse(init.body) as Record<string, unknown>) : {};
  await new Promise((r) => setTimeout(r, process.env.NODE_ENV === 'test' ? 0 : 150));
  for (const [m, re, handler] of routes) {
    if (m !== method) continue;
    const match = re.exec(path);
    if (match) return handler({ method, path, query: url.searchParams, body, headers }, match.slice(1));
  }
  return problem(404, 'Nicht gefunden.');
}
