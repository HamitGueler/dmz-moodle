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

  it('Kreiskurse sieht nur das bestätigte Kreismitglied, Gemeinschaftskurse alle', async () => {
    const anonymous = new ApiClient('https://vorschau.dmz-moodle.invalid', () => null, () => undefined, previewFetch);
    const circles = await anonymous.circles();
    const sisters = circles.find((c) => c.name === 'Schwesternkreis')!;
    const brothers = circles.find((c) => c.name === 'Brüderkreis')!;

    const student = await as('schueler');
    const titles = (await student.courses()).items.map((c) => c.title);
    expect(titles).toEqual(expect.arrayContaining(['Die Krone der Braut', 'Tajwid für Anfänger']));
    expect(titles).not.toContain('Usul al-Fiqh');

    // Neu registriert mit Kreiswahl: erst nach Bestätigung sichtbar.
    let token: string | null = null;
    const fresh = new ApiClient('https://vorschau.dmz-moodle.invalid', () => token, () => undefined, previewFetch);
    const reg = await fresh.register({ username: 'neue.schwester', displayName: 'Neue Schwester', password: 'lang-genug-1', communityCode: PREVIEW_COMMUNITY_CODE, circleId: sisters.id });
    token = reg.token;
    expect(reg.user.circleStatus).toBe('Pending');
    expect((await fresh.courses()).items.map((c) => c.title)).not.toContain('Die Krone der Braut');

    const teacher = await as('lehrer');
    await teacher.confirmCircleMember(sisters.id, reg.user.id);
    expect((await fresh.courses()).items.map((c) => c.title)).toContain('Die Krone der Braut');

    // Lehrkraft darf zuordnen, aber keine Kreise anlegen.
    await expect(teacher.createCircle({ name: 'Neuer Kreis' })).rejects.toMatchObject({ status: 403 });
    await teacher.assignCircle(brothers.id, 'neue.schwester');
    expect((await fresh.courses()).items.map((c) => c.title)).toContain('Usul al-Fiqh');
  });

  it('Kurs kopieren ergibt Entwurf mit Abschnitten und Material für anderen Kreis', async () => {
    const teacher = await as('lehrer');
    const circles = await teacher.circles();
    const brothers = circles.find((c) => c.name === 'Brüderkreis')!;
    const crown = (await teacher.courses()).items.find((c) => c.title === 'Die Krone der Braut')!;
    const copy = await teacher.copyCourse(crown.id, { audience: 'Circles', circleIds: [brothers.id] });
    expect(copy.title).toBe('Die Krone der Braut (Kopie)');
    expect(copy.status).toBe('Draft');
    expect(copy.circles.map((c) => c.id)).toEqual([brothers.id]);
    expect(copy.sections[0]!.materials).toHaveLength(1);
    await expect(teacher.copyCourse(crown.id, { audience: 'Circles', circleIds: [] })).rejects.toMatchObject({ status: 400 });
    const student = await as('schueler');
    await expect(student.copyCourse(crown.id, {})).rejects.toMatchObject({ status: 403 });
  });

  it('Material: Markdown, Link und Datei; Schüler lesen nur', async () => {
    const teacher = await as('lehrer');
    const tajwid = (await teacher.courses()).items.find((c) => c.title.startsWith('Tajwid'))!;
    const detail = await teacher.course(tajwid.id);
    const sectionId = detail.sections[2]!.id;
    const text = await teacher.addMaterial(tajwid.id, sectionId, { kind: 'Text', title: 'Regeln', body: '**Izhar** vor Kehllauten' });
    await expect(teacher.addMaterial(tajwid.id, sectionId, { kind: 'Link', title: 'Böse', url: 'javascript:alert(1)' })).rejects.toMatchObject({ status: 400 });
    const upload = await teacher.uploadMaterial(tajwid.id, sectionId, { name: 'Übung.pdf', size: 3, file: new Blob(['abc'], { type: 'application/pdf' }) });
    expect(upload).toMatchObject({ kind: 'File', title: 'Übung', contentType: 'application/pdf', size: 3 });
    await expect(teacher.uploadMaterial(tajwid.id, sectionId, { name: 'virus.exe', size: 3, file: new Blob(['abc']) })).rejects.toMatchObject({ status: 400 });
    await teacher.updateMaterial(tajwid.id, sectionId, text.id, { title: 'Regeln neu', body: 'Neu' }, text.version);
    await expect(teacher.updateMaterial(tajwid.id, sectionId, text.id, { title: 'Alt', body: 'Alt' }, text.version)).rejects.toMatchObject({ status: 409 });

    const student = await as('schueler');
    const view = await student.course(tajwid.id);
    expect(view.sections.find((s) => s.id === sectionId)!.materials.map((m) => m.title)).toEqual(['Regeln neu', 'Übung']);
    await expect(student.addMaterial(tajwid.id, sectionId, { kind: 'Text', title: 'x', body: 'x' })).rejects.toMatchObject({ status: 403 });
    const link = await student.fileLink(tajwid.id, sectionId, upload.id);
    expect(link.url).toBeTruthy();
  });

  it('Quiz: Schüler sieht keine Lösungen, gibt einmal ab, Lehrkraft bewertet die Textaufgabe', async () => {
    const teacher = await as('lehrer');
    const tajwid = (await teacher.courses()).items.find((c) => c.title.startsWith('Tajwid'))!;
    const sectionId = (await teacher.course(tajwid.id)).sections[0]!.id;
    await expect(
      teacher.createQuiz(tajwid.id, sectionId, { title: 'Test', description: '', required: false, dueAt: null, visible: true, questions: [{ kind: 'SingleChoice', prompt: 'Frage?', points: 1, options: [{ text: 'A', correct: false }, { text: 'B', correct: false }] }] }),
    ).rejects.toMatchObject({ status: 400, message: 'Frage 1: Bitte genau eine richtige Antwort markieren.' });
    const quiz = await teacher.createQuiz(tajwid.id, sectionId, {
      title: 'Kurztest', description: '', required: true, dueAt: null, visible: true,
      questions: [
        { kind: 'TrueFalse', prompt: 'Tajwid regelt die Rezitation.', points: 1, options: [{ text: 'Wahr', correct: true }, { text: 'Falsch', correct: false }] },
        { kind: 'Text', prompt: 'Warum?', points: 2, sampleAnswer: 'Damit die Bedeutung stimmt.' },
      ],
    });

    const student = await as('schueler');
    const view = await student.quiz(tajwid.id, quiz.id);
    expect(view.canSubmit).toBe(true);
    expect(view.questions.flatMap((q) => q.options).every((o) => o.isCorrect === null)).toBe(true);
    expect(view.questions[1]!.sampleAnswer).toBeNull();
    const [tf, text] = view.questions;
    const done = await student.submitQuiz(tajwid.id, quiz.id, [{ questionId: tf!.id, optionIds: [tf!.options[0]!.id] }, { questionId: text!.id, text: 'Damit nichts verfälscht wird.' }]);
    expect(done.mySubmission).toMatchObject({ status: 'AwaitingReview', score: 1, maxScore: 3 });
    expect(done.questions[0]!.options[0]!.isCorrect).toBe(true);
    await expect(student.submitQuiz(tajwid.id, quiz.id, [])).rejects.toMatchObject({ status: 409 });
    await expect(teacher.submitQuiz(tajwid.id, quiz.id, [])).rejects.toMatchObject({ status: 400 });

    const [sub] = await teacher.submissions(tajwid.id, quiz.id);
    await expect(teacher.grade(tajwid.id, quiz.id, sub!.id, [{ questionId: text!.id, points: 5 }])).rejects.toMatchObject({ status: 400 });
    await expect(student.grade(tajwid.id, quiz.id, sub!.id, [{ questionId: text!.id, points: 2 }])).rejects.toMatchObject({ status: 403 });
    const graded = await teacher.grade(tajwid.id, quiz.id, sub!.id, [{ questionId: text!.id, points: 2 }]);
    expect(graded).toMatchObject({ status: 'Graded', score: 3 });
    const summary = (await student.course(tajwid.id)).sections[0]!.quizzes.find((q) => q.id === quiz.id)!;
    expect(summary.mySubmission).toMatchObject({ status: 'Graded', score: 3 });
    expect(summary.submissionCount).toBeNull();

    // Nach Abgaben sind die Fragen fest, Frist und Pflicht lassen sich ändern.
    const fresh = await teacher.quiz(tajwid.id, quiz.id);
    expect(fresh.hasSubmissions).toBe(true);
    await expect(teacher.updateQuiz(tajwid.id, quiz.id, { title: 'Kurztest', description: '', required: false, dueAt: null, visible: true, questions: [{ kind: 'Text', prompt: 'Neu?', points: 1 }] }, fresh.version)).rejects.toMatchObject({ status: 400 });
    const changed = await teacher.updateQuiz(tajwid.id, quiz.id, { title: 'Kurztest', description: '', required: false, dueAt: null, visible: true, questions: null }, fresh.version);
    expect(changed.required).toBe(false);
    await expect(teacher.updateQuiz(tajwid.id, quiz.id, { title: 'Alt', description: '', required: true, dueAt: null, visible: true, questions: null }, fresh.version)).rejects.toMatchObject({ status: 409 });
  });

  it('Quiz: Bild-Frage, Datei-Abgabe und Audio-Antwort mit Handbewertung', async () => {
    const teacher = await as('lehrer');
    const tajwid = (await teacher.courses()).items.find((c) => c.title.startsWith('Tajwid'))!;
    const detail = await teacher.course(tajwid.id);
    const image = await teacher.uploadQuizImage(tajwid.id, { name: 'karte.png', size: 3, file: new Blob(['png'], { type: 'image/png' }) });
    await expect(teacher.uploadQuizImage(tajwid.id, { name: 'virus.exe', size: 3, file: new Blob(['x']) })).rejects.toMatchObject({ status: 400 });
    const quiz = await teacher.createQuiz(tajwid.id, detail.sections[2]!.id, {
      title: 'Hausaufgabe', description: '', required: false, dueAt: null, visible: true,
      questions: [
        { kind: 'SingleChoice', prompt: 'Was zeigt das Bild?', points: 1, options: [{ text: 'Mekka', correct: true }, { text: 'Medina', correct: false }], imageId: image.id },
        { kind: 'FileUpload', prompt: 'Lade deine Abschrift hoch.', points: 4, options: [] },
        { kind: 'Audio', prompt: 'Nimm Sure 1 auf.', points: 5, options: [] },
      ],
    });
    expect(quiz.questions[0]!.imageUrl).toBe(image.url);

    const student = await as('schueler');
    const view = await student.quiz(tajwid.id, quiz.id);
    const q = view.questions;
    const answers = q.map((x, i) => ({ questionId: x.id, optionIds: i === 0 ? [x.options[0]!.id] : [], text: '' }));
    await expect(student.submitQuiz(tajwid.id, quiz.id, answers, { [q[2]!.id]: { name: 'aufnahme.pdf', size: 3, file: new Blob(['abc']) } })).rejects.toMatchObject({ status: 400 });
    const done = await student.submitQuiz(tajwid.id, quiz.id, answers, {
      [q[1]!.id]: { name: 'abschrift.pdf', size: 3, file: new Blob(['abc'], { type: 'application/pdf' }) },
      [q[2]!.id]: { name: 'aufnahme.webm', size: 4, file: new Blob(['abcd'], { type: 'audio/webm' }) },
    });
    expect(done.mySubmission).toMatchObject({ status: 'AwaitingReview', score: 1 });
    expect(done.mySubmission!.answers[1]).toMatchObject({ fileName: 'abschrift.pdf', points: null });
    expect(done.mySubmission!.answers[1]!.fileUrl).toBeTruthy();

    const [submission] = await teacher.submissions(tajwid.id, quiz.id);
    expect(submission!.answers[2]!.fileName).toBe('aufnahme.webm');
    const graded = await teacher.grade(tajwid.id, quiz.id, submission!.id, [{ questionId: q[1]!.id, points: 4 }, { questionId: q[2]!.id, points: 3 }]);
    expect(graded).toMatchObject({ status: 'Graded', score: 8 });
  });

  it('Quiz mit abgelaufener Frist und ausgeblendete Quizze', async () => {
    const teacher = await as('lehrer');
    const tajwid = (await teacher.courses()).items.find((c) => c.title.startsWith('Tajwid'))!;
    const sectionId = (await teacher.course(tajwid.id)).sections[0]!.id;
    const questions = [{ kind: 'Text' as const, prompt: 'Frage?', points: 1 }];
    const late = await teacher.createQuiz(tajwid.id, sectionId, { title: 'Alt', description: '', required: true, dueAt: new Date(Date.now() - 60_000).toISOString(), visible: true, questions });
    const hidden = await teacher.createQuiz(tajwid.id, sectionId, { title: 'Versteckt', description: '', required: false, dueAt: null, visible: false, questions });
    const student = await as('schueler');
    expect((await student.quiz(tajwid.id, late.id)).canSubmit).toBe(false);
    await expect(student.submitQuiz(tajwid.id, late.id, [])).rejects.toMatchObject({ status: 400 });
    await expect(student.quiz(tajwid.id, hidden.id)).rejects.toMatchObject({ status: 404 });
  });

  it('Quiz-Optionen: Versuche, Bestehensgrenze, Start bei Zeitlimit, Ergebnis nach der Frist', async () => {
    const teacher = await as('lehrer');
    const tajwid = (await teacher.courses()).items.find((c) => c.title.startsWith('Tajwid'))!;
    const sectionId = (await teacher.course(tajwid.id)).sections[0]!.id;
    const questions = [{ kind: 'TrueFalse' as const, prompt: 'Stimmt das?', points: 2, options: [{ text: 'Wahr', correct: true }, { text: 'Falsch', correct: false }] }];
    const base = { description: '', required: false, dueAt: null, visible: true, questions };
    await expect(teacher.createQuiz(tajwid.id, sectionId, { ...base, title: 'Kaputt', timeLimitMinutes: 0 })).rejects.toMatchObject({ status: 400 });
    const quiz = await teacher.createQuiz(tajwid.id, sectionId, { ...base, title: 'Zwei Versuche', maxAttempts: 2, passPercent: 50 });
    const student = await as('schueler');
    const q = (await student.quiz(tajwid.id, quiz.id)).questions[0]!;
    const first = await student.submitQuiz(tajwid.id, quiz.id, [{ questionId: q.id, optionIds: [q.options[1]!.id] }]);
    expect(first.canSubmit).toBe(true);
    expect(first.passed).toBe(false);
    expect(first.solutionsVisible).toBe(false);
    expect(first.questions[0]!.options.every((o) => o.isCorrect === null)).toBe(true);
    const second = await student.submitQuiz(tajwid.id, quiz.id, [{ questionId: q.id, optionIds: [q.options[0]!.id] }]);
    expect(second.canSubmit).toBe(false);
    expect(second.solutionsVisible).toBe(true);
    expect(second.passed).toBe(true);
    expect(second.mySubmission).toMatchObject({ score: 2, attempt: 2 });
    await expect(student.submitQuiz(tajwid.id, quiz.id, [])).rejects.toMatchObject({ status: 409 });
    expect((await teacher.submissions(tajwid.id, quiz.id)).map((s) => s.attempt).sort()).toEqual([1, 2]);

    const timed = await teacher.createQuiz(tajwid.id, sectionId, { ...base, title: 'Mit Zeit', timeLimitMinutes: 20 });
    await expect(student.submitQuiz(tajwid.id, timed.id, [])).rejects.toMatchObject({ status: 400 });
    const running = await student.startQuiz(tajwid.id, timed.id);
    expect(running.startedAt).not.toBeNull();
    expect((await student.startQuiz(tajwid.id, timed.id)).startedAt).toBe(running.startedAt);
    await student.submitQuiz(tajwid.id, timed.id, []);

    const due = new Date(Date.now() + 2 * 86_400_000).toISOString();
    const delayed = await teacher.createQuiz(tajwid.id, sectionId, { ...base, title: 'Später', dueAt: due, resultAfterDue: true, passPercent: 50 });
    const hidden = await student.submitQuiz(tajwid.id, delayed.id, []);
    expect(hidden).toMatchObject({ resultHidden: true, solutionsVisible: false, passed: null });
    expect(hidden.mySubmission!.score).toBe(0);
  });

  it('Banner, Teilnehmer-Vorschläge und Fehlerprotokoll', async () => {
    const teacher = await as('lehrer');
    const tajwid = (await teacher.courses()).items.find((c) => c.title.startsWith('Tajwid'))!;
    const detail = await teacher.course(tajwid.id);
    await expect(teacher.setBannerColor(tajwid.id, '#FF00FF', detail.version)).rejects.toMatchObject({ status: 400 });
    const colored = await teacher.setBannerColor(tajwid.id, '#3e6b73', detail.version);
    expect(colored.banner.color).toBe('#3E6B73');
    await expect(teacher.setBannerColor(tajwid.id, null, detail.version)).rejects.toMatchObject({ status: 409 });
    await expect(teacher.uploadBanner(tajwid.id, { name: 'bild.gif', size: 3, file: new Blob(['abc']) }, colored.version)).rejects.toMatchObject({ status: 400 });

    const hits = await teacher.searchUsers('fa');
    expect(hits[0]!.displayName).toBe('Fatima Demir');
    const student = await as('schueler');
    await expect(student.searchUsers('fa')).rejects.toMatchObject({ status: 403 });

    await student.reportErrors([{ source: 'api', name: 'TypeError', message: 'kaputt' }], 'web', '1.0.0');
    await expect(student.clientErrors()).rejects.toMatchObject({ status: 403 });
    const admin = await as('admin');
    expect((await admin.clientErrors())[0]).toMatchObject({ name: 'TypeError', role: 'Student', platform: 'web' });
    await admin.clearClientErrors();
    expect(await admin.clientErrors()).toHaveLength(0);
  });

  it('Hinweise: Kreis-Hinweis nur für den Kreis, Kurs-Hinweise schreibt nur die Kursleitung, Quizfristen in der Übersicht', async () => {
    const student = await as('schueler');
    const agenda = await student.agenda();
    expect(agenda.notices.map((n) => n.title)).toEqual(expect.arrayContaining(['Diese Woche fällt der Kreis aus', 'Mushaf mitbringen']));
    expect(agenda.deadlines.map((d) => d.quizTitle)).toContain('Wiederholung: Makharidsch');
    const tajwid = (await student.courses({ pageSize: 100 })).items.find((c) => c.title === 'Tajwid für Anfänger')!;
    await expect(student.createNotice({ courseId: tajwid.id }, { title: 'Von mir', body: '', dueAt: null, expiresAt: null })).rejects.toMatchObject({ status: 403 });

    const teacher = await as('lehrer');
    await expect(teacher.createNotice({ courseId: tajwid.id }, { title: 'Alt', body: '', dueAt: null, expiresAt: new Date(Date.now() - 60_000).toISOString() })).rejects.toMatchObject({ status: 400 });
    const created = await teacher.createNotice({ courseId: tajwid.id }, { title: 'Neuer Raum', body: 'Ab jetzt Raum 2', dueAt: null, expiresAt: new Date(Date.now() + 86_400_000).toISOString() });
    expect((await student.notices({ courseId: tajwid.id })).map((n) => n.id)).toContain(created.id);
    await expect(teacher.updateNotice(created.id, { title: 'Neuer Raum 3', body: '', dueAt: null, expiresAt: null }, '"veraltet"')).rejects.toMatchObject({ status: 409 });
    await teacher.deleteNotice(created.id);
    expect((await student.notices({ courseId: tajwid.id })).map((n) => n.id)).not.toContain(created.id);
  });
});

