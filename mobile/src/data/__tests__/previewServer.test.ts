import { ApiClient } from '../api';
import { PREVIEW_COMMUNITY_CODE, PREVIEW_PASSWORD, previewFetch, resetPreview } from '../preview/server';

/** Der Vorschau-Server muss sich wie das Backend verhalten (gleiche Rechte, gleiche Fehler). */
async function as(username: string) {
  let token: string | null = null;
  const api = new ApiClient('https://vorschau.dmz-moodle.invalid', () => token, () => undefined, previewFetch);
  token = (await api.login(username, PREVIEW_PASSWORD)).token;
  return api;
}

describe('Vorschau-Server', () => {
  beforeEach(() => resetPreview());

  it('Anmeldung mit falschem Passwort scheitert mit derselben Meldung wie das Backend', async () => {
    const api = new ApiClient('https://vorschau.dmz-moodle.invalid', () => null, () => undefined, previewFetch);
    await expect(api.login('lehrer', 'falsch')).rejects.toMatchObject({ status: 401, message: 'Benutzername oder Passwort ist falsch.' });
  });

  it('Registrierung braucht den Gemeinschaftscode', async () => {
    const api = new ApiClient('https://vorschau.dmz-moodle.invalid', () => null, () => undefined, previewFetch);
    await expect(api.register({ username: 'neu.test', displayName: 'Neu', password: 'lang-genug-1', communityCode: '0000' })).rejects.toMatchObject({ status: 400 });
    const ok = await api.register({ username: 'neu.test', displayName: 'Neu', password: 'lang-genug-1', communityCode: PREVIEW_COMMUNITY_CODE });
    expect(ok.user.role).toBe('Student');
    await expect(api.register({ username: 'neu.test', displayName: 'Neu', password: 'lang-genug-1', communityCode: PREVIEW_COMMUNITY_CODE })).rejects.toMatchObject({ status: 409 });
  });

  it('Lehrkraft legt Kurs an, veröffentlicht, Schüler tritt per Schlüssel bei', async () => {
    const teacher = await as('lehrer');
    const course = await teacher.createCourse({ title: 'Fiqh Grundlagen', description: '' });
    expect(course.status).toBe('Draft');
    expect(course.sections).toHaveLength(1);
    const { enrollmentKey } = await teacher.newEnrollmentKey(course.id);

    const student = await as('schueler');
    await expect(student.enroll(enrollmentKey)).rejects.toMatchObject({ status: 400 });
    await expect(student.course(course.id)).rejects.toMatchObject({ status: 404 });

    // Der neue Schlüssel ändert den Kurs (neue Version); also frischen Stand verwenden.
    const fresh = await teacher.course(course.id);
    const published = await teacher.setCourseStatus(course.id, 'Published', fresh.version);
    expect(published.status).toBe('Published');
    await student.enroll(enrollmentKey.toLowerCase().slice(0, 4) + '-' + enrollmentKey.slice(4));
    const view = await student.course(course.id);
    expect(view.myRole).toBe('Student');
    expect(view.enrollmentKey).toBeNull();
    expect(view.permissions.canManage).toBe(false);
  });

  it('Schüler dürfen keine Kurse anlegen, veraltete Änderungen ergeben 409', async () => {
    const student = await as('schueler');
    await expect(student.createCourse({ title: 'Mein Kurs', description: '' })).rejects.toMatchObject({ status: 403 });
    const teacher = await as('lehrer');
    const c = await teacher.createCourse({ title: 'Versionstest', description: '' });
    await teacher.updateCourse(c.id, { title: 'Version 2', description: '' }, c.version);
    await expect(teacher.updateCourse(c.id, { title: 'Version alt', description: '' }, c.version)).rejects.toMatchObject({ status: 409 });
  });

  it('Löschen erst nach Archivieren, ausgeblendete Abschnitte nur für Lehrkräfte', async () => {
    const teacher = await as('lehrer');
    const list = await teacher.courses();
    const tajwid = list.items.find((c) => c.title.startsWith('Tajwid'))!;
    const detail = await teacher.course(tajwid.id);
    expect(detail.sections.some((s) => !s.visible)).toBe(true);
    await expect(teacher.deleteCourse(tajwid.id, detail.version)).rejects.toMatchObject({ status: 400 });

    const student = await as('schueler');
    const studentView = await student.course(tajwid.id);
    expect(studentView.sections.every((s) => s.visible)).toBe(true);
    const members = await student.members(tajwid.id);
    expect(members.every((m) => m.role === 'Teacher' || m.username === 'schueler')).toBe(true);

    const archived = await teacher.setCourseStatus(tajwid.id, 'Archived', detail.version);
    await expect(teacher.addSection(tajwid.id, { title: 'Neu' })).rejects.toMatchObject({ status: 403 });
    await teacher.deleteCourse(tajwid.id, archived.version);
    await expect(teacher.course(tajwid.id)).rejects.toMatchObject({ status: 404 });
  });

  it('Abschnitte anlegen, sortieren, ausblenden', async () => {
    const teacher = await as('lehrer');
    const c = await teacher.createCourse({ title: 'Sortiertest', description: '' });
    const s2 = await teacher.addSection(c.id, { title: 'Woche 1' });
    const first = c.sections[0]!;
    await teacher.reorderSections(c.id, [s2.id, first.id]);
    await teacher.updateSection(c.id, first.id, { visible: false }, first.version);
    const after = await teacher.course(c.id);
    expect(after.sections.map((s) => s.title)).toEqual(['Woche 1', 'Allgemeines']);
    await expect(teacher.reorderSections(c.id, [s2.id])).rejects.toMatchObject({ status: 409 });
  });

  it('Verwaltung nur für Admins; letzte Lehrkraft bleibt', async () => {
    const teacher = await as('lehrer');
    await expect(teacher.users()).rejects.toMatchObject({ status: 403 });
    const admin = await as('admin');
    const users = await admin.users({ search: 'amina' });
    expect(users.items[0]!.username).toBe('schueler');
    const created = await admin.createUser({ username: 'neue.lehrkraft', displayName: 'Neue Lehrkraft', role: 'Teacher' });
    expect(created.user.mustChangePassword).toBe(true);
    const me = await admin.me();
    await expect(admin.updateUser(me.id, { role: 'Student' })).rejects.toMatchObject({ status: 400 });
    const code = await admin.setCommunityCode(null);
    expect(code.code).toMatch(/^\d{4}$/);

    const c = (await teacher.courses()).items[0]!;
    const members = await teacher.members(c.id);
    const t = members.find((m) => m.role === 'Teacher')!;
    await expect(teacher.removeMember(c.id, t.userId)).rejects.toMatchObject({ status: 400 });
  });

  it('kein Kurs bleibt ohne Lehrkraft: weder durch Herabstufen im Kurs noch in der Verwaltung', async () => {
    const teacher = await as('lehrer');
    const course = await teacher.createCourse({ title: 'Nur eine Lehrkraft', description: '' });
    await expect(teacher.addMember(course.id, 'lehrer', 'Student')).rejects.toMatchObject({ status: 400, message: 'Ein Kurs braucht mindestens eine Lehrkraft.' });

    const admin = await as('admin');
    const lehrer = (await admin.users({ search: 'lehrer' })).items.find((u) => u.username === 'lehrer')!;
    await expect(admin.updateUser(lehrer.id, { role: 'Student' })).rejects.toMatchObject({ status: 400 });
    await expect(admin.updateUser(lehrer.id, { displayName: ' ' })).rejects.toMatchObject({ status: 400 });
    expect((await admin.users({ search: 'lehrer' })).items.find((u) => u.username === 'lehrer')!.role).toBe('Teacher');
  });

  it('Schüler·in kann austreten, auch wenn der Kurs wieder Entwurf ist', async () => {
    const teacher = await as('lehrer');
    const student = await as('schueler');
    const me = (await student.me()).id;
    await student.enroll('S1RA7MKA');
    const course = (await student.courses()).items.find((c) => c.title.startsWith('Sira'))!;
    const fresh = await teacher.course(course.id);
    await teacher.setCourseStatus(course.id, 'Draft', fresh.version);
    await expect(student.course(course.id)).rejects.toMatchObject({ status: 404 });
    await expect(student.removeMember(course.id, me)).resolves.toBeUndefined();
  });
});
