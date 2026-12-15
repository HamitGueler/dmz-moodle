import * as rules from '../../domain/rules';
import {
  circleNameError,
  contentTypeFor,
  courseTitleError,
  displayNameError,
  audioAnswerError,
  fileError,
  isCommunityCode,
  materialBodyError,
  materialTitleError,
  questionError, quizOptionsError,
  quizTitleError,
  bannerImageError,
  limits,
  normalizeEnrollmentKey,
  normalizeUsername,
  passwordError,
  sectionTitleError,
  urlError,
  usernameError,
} from '../../domain/validation';
import { courseAccents } from '../../domain/format';
import { isFileKind, isManualKind, scoreAnswer, splitPair } from '../../domain/scoring';
import type { Answer, Notice, Circle, CircleMember, CircleRef, ClientErrorEntry, CourseAudience, CourseDetail, CourseRole, CourseStatus, CourseSummary, Material, MaterialKind, Member, Question, QuestionKind, QuizDetail, QuizOptions, QuizSummary, Section, Submission, User, UserRole } from '../types';
import { sampleImage, sampleImageSize, samplePdf, samplePdfSize } from './sampleFiles';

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
type StoredQuestion = Omit<Question, 'options' | 'choices' | 'imageId' | 'imageUrl'> & { imageId?: string | null; options: { id: string; text: string; isCorrect: boolean }[] };
type StoredAnswer = Omit<Answer, 'fileName' | 'fileSize' | 'fileUrl'> & Partial<Pick<Answer, 'fileName' | 'fileSize' | 'fileUrl'>>;
type StoredQuiz = Omit<QuizDetail, 'questions' | 'canManage' | 'canSubmit' | 'hasSubmissions' | 'mySubmission' | 'maxScore' | keyof QuizOptions | 'attemptsUsed' | 'startedAt' | 'resultHidden' | 'solutionsVisible' | 'passed'> & Partial<QuizOptions> & { starts?: { userId: string; attempt: number; startedAt: string }[]; position: number; questions: StoredQuestion[]; submissions: StoredSubmission[] };
type StoredSubmission = Omit<Submission, 'circleId' | 'circleName' | 'answers' | 'attempt'> & { attempt?: number; answers: StoredAnswer[] };
/** Bild einer Frage; Adresse wie bei Material im Speicher des Browsers (Datenadresse, bleibt beim Neuladen erhalten). */
type StoredImage = { id: string; courseId: string; url: string; fileName: string };
type StoredSection = Omit<Section, 'materials' | 'quizzes'> & { materials: StoredMaterial[]; quizzes: StoredQuiz[] };
type StoredCourse = Omit<CourseDetail, 'myRole' | 'teachers' | 'studentCount' | 'permissions' | 'sections' | 'circles'> & { sections: StoredSection[]; circleIds: string[] };
type Membership = { courseId: string; userId: string; role: CourseRole; joinedAt: string };
type StoredNotice = { id: string; courseId: string | null; circleId: string | null; title: string; body: string; dueAt: string | null; expiresAt: string | null; createdById: string; createdAt: string; version: string };
type State = { users: StoredUser[]; courses: StoredCourse[]; members: Membership[]; circles: Circle[]; communityCode: string; clientErrors: ClientErrorEntry[]; notices: StoredNotice[]; images?: StoredImage[] };

// v3: Quizze, Kursbanner und Fehlerprotokoll. Ältere Vorschaudaten werden verworfen.
const STORAGE_KEY = 'dmz-moodle-vorschau-v9';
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
  const file = (title: string, position: number, fileName: string, contentType: string, size: number, fileUrl: string): StoredMaterial => ({
    id: uid(), kind: 'File', title, body: null, url: null, fileName, contentType, size, position, updatedAt: t, version: version(), fileUrl,
  });
  const section = (title: string, summary: string, position: number, visible = true, materials: StoredMaterial[] = [], quizzes: StoredQuiz[] = []): StoredSection => ({ id: uid(), title, summary, position, visible, version: version(), materials, quizzes });
  const option = (text: string, isCorrect = false) => ({ id: uid(), text, isCorrect });
  const question = (kind: QuestionKind, prompt: string, points: number, options: { id: string; text: string; isCorrect: boolean }[] = [], sampleAnswer: string | null = null): StoredQuestion => ({ id: uid(), kind, prompt, points, options, sampleAnswer });
  const makharidschQuiz: StoredQuiz = {
    id: uid(), sectionId: '', title: 'Wiederholung: Makharidsch', description: 'Kurze Wiederholung zu den Artikulationsstellen. Die Auswahlfragen werden sofort ausgewertet, die Textaufgabe bewertet die Lehrkraft.',
    required: true, dueAt: new Date(Date.now() + 7 * 86_400_000).toISOString(), visible: true, position: 0, version: version(),
    questions: [
      question('SingleChoice', 'Wie viele Hauptbereiche der Artikulation gibt es?', 2, [option('Drei'), option('Fünf', true), option('Sieben')]),
      question('MultipleChoice', 'Welche Bereiche gehören zu den Artikulationsstellen?', 2, [option('Der Rachen (al-Halq)', true), option('Die Lippen (asch-Schafatan)', true), option('Die Ohren')]),
      question('TrueFalse', 'Die Nase (al-Chaischum) ist eine Artikulationsstelle.', 1, [option('Wahr', true), option('Falsch')]),
      question('Text', 'Beschreibe in eigenen Worten, warum die richtige Aussprache wichtig ist.', 3, [], 'Weil sich sonst die Bedeutung der Wörter ändern kann.'),
    ],
    submissions: [],
  };
  const mixedQuiz: StoredQuiz = {
    id: uid(), sectionId: '', title: 'Mischtest: Lücken, Zuordnen, Ordnen', description: 'Zeigt die weiteren Fragetypen. Alles hier wird sofort ausgewertet; nur die Kurzantwort bewertet bei einer anderen Schreibweise die Lehrkraft.',
    required: false, dueAt: null, visible: true, position: 1, version: version(),
    questions: [
      question('Cloze', 'Der Mundraum heißt auf Arabisch al-___, der Rachen al-___.', 2, [option('Dschauf|Jawf', true), option('Halq', true)]),
      question('Matching', 'Ordne den Bereich seiner Stelle zu.', 3, [option('al-Halq\tRachen', true), option('asch-Schafatan\tLippen', true), option('al-Lisan\tZunge', true)]),
      question('Ordering', 'Bringe die Schritte der Rezitation in die richtige Reihenfolge.', 2, [option('Eintreten und Wudu', true), option('Um Schutz bitten (Isti\u2019adha)', true), option('Basmala sprechen', true), option('Rezitieren', true)]),
      question('ShortAnswer', 'Wie heißt die Lehre von der richtigen Koranrezitation?', 1, [option('Tajwid', true), option('Tadschwid', true)], 'Tajwid'),
    ],
    submissions: [],
  };
  const sampleQuestionImage: StoredImage = { id: uid(), courseId: '', url: sampleImage, fileName: 'artikulationsstellen.png' };
  const homeworkQuiz: StoredQuiz = {
    id: uid(), sectionId: '', title: 'Hausaufgabe: Rezitation', description: 'Lade deine Abschrift hoch und nimm eine kurze Rezitation auf. Deine Lehrkraft bewertet beides.',
    required: false, dueAt: null, visible: true, position: 2, version: version(),
    questions: [
      { ...question('SingleChoice', 'Was zeigt das Bild?', 1, [option('Die Artikulationsstellen', true), option('Eine Landkarte'), option('Ein Kalenderblatt')]), imageId: sampleQuestionImage.id },
      question('FileUpload', 'Lade deine Abschrift der ersten Zeilen hoch (Foto oder PDF).', 4, [], 'Auf Sauberkeit und Vollständigkeit achten.'),
      question('Audio', 'Nimm Sure al-Fatiha auf.', 5),
    ],
    submissions: [],
  };
  const finalQuiz: StoredQuiz = {
    id: uid(), sectionId: '', title: 'Abschlusstest Woche 1', description: 'Zeigt die Abschlusstest-Optionen: 20 Minuten, zwei Versuche, bestanden ab 60 %, Fragen gemischt.',
    required: false, dueAt: null, visible: true, position: 3, version: version(),
    timeLimitMinutes: 20, shuffleQuestions: true, maxAttempts: 2, passPercent: 60, resultAfterDue: false,
    questions: [
      question('SingleChoice', 'Welcher Bereich gehört zum Hals?', 3, [option('Der Rachen (al-Halq)', true), option('Die Lippen'), option('Die Zunge')]),
      question('TrueFalse', 'Die Lippen (asch-Schafatan) sind eine Artikulationsstelle.', 2, [option('Wahr', true), option('Falsch')]),
    ],
    submissions: [],
  };
  const course = (title: string, description: string, status: CourseStatus, sections: StoredSection[], key: string | null, audience: CourseAudience = 'Enrolled', circles: Circle[] = []): StoredCourse => ({
    id: uid(), title, description, status, enrollmentKey: key, createdAt: t, updatedAt: t, version: version(), sections, audience, circleIds: circles.map((c) => c.id),
    banner: { color: null, imageUrl: null },
  });
  const tajwid = course('Tajwid für Anfänger', 'Die Regeln der Koranrezitation Schritt für Schritt: Aussprache der Buchstaben, Dehnungen und Pausen. Für Brüder und Schwestern.', 'Published', [
    section('Allgemeines', 'Ablauf, Termine und Ansprechpartner.', 0, true, [
      material('Text', 'Willkommen', 0, { body: '## Willkommen zum Tajwid-Kurs\n\nWir treffen uns **jeden Samstag um 10 Uhr**. Bitte bringt euren Mushaf mit.\n\n- Woche 1: Artikulationsstellen\n- Woche 2: Nun Sakina und Tanwin\n- Woche 3: Dehnungen\n\n> Wer den Koran gut rezitiert, ist mit den edlen Engeln.' }),
      material('Link', 'Rezitation zum Mitlesen', 1, { url: 'https://quran.com' }),
    ]),
    section('Woche 1: Makharidsch', 'Artikulationsstellen der arabischen Buchstaben.', 1, true, [
      material('Text', 'Die fünf Bereiche', 0, { body: '1. Der Mundraum (*al-Dschauf*)\n2. Der Rachen (*al-Halq*)\n3. Die Zunge (*al-Lisan*)\n4. Die Lippen (*asch-Schafatan*)\n5. Die Nase (*al-Chaischum*)' }),
      file('Arbeitsblatt Woche 1', 1, 'arbeitsblatt-woche-1.pdf', 'application/pdf', samplePdfSize, samplePdf),
      file('Übersicht als Bild', 2, 'makharidsch-uebersicht.png', 'image/png', sampleImageSize, sampleImage),
    ], [makharidschQuiz, mixedQuiz, homeworkQuiz, finalQuiz]),
    section('Woche 2: Nun Sakina und Tanwin', 'Izhar, Idgham, Iqlab und Ikhfa.', 2),
    section('Woche 3: Madd', 'Natürliche und abgeleitete Dehnungen.', 3, false),
  ], 'K7QM4XPA', 'Circles', [brothers, youngBrothers, sisters]);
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
  makharidschQuiz.sectionId = tajwid.sections[1]!.id;
  mixedQuiz.sectionId = tajwid.sections[1]!.id;
  homeworkQuiz.sectionId = tajwid.sections[1]!.id;
  finalQuiz.sectionId = tajwid.sections[1]!.id;
  sampleQuestionImage.courseId = tajwid.id;
  // Eine Abgabe von Bilal, die noch auf Bewertung wartet: so ist die Bewertungsansicht gleich gefüllt.
  const bilal = others[0]!;
  const [q1, q2, q3, q4] = makharidschQuiz.questions as [StoredQuestion, StoredQuestion, StoredQuestion, StoredQuestion];
  makharidschQuiz.submissions.push({
    id: uid(), userId: bilal.id, displayName: bilal.displayName, username: bilal.username, status: 'AwaitingReview', score: 3, maxScore: 8, submittedAt: t, gradedAt: null,
    answers: [
      { questionId: q1.id, optionIds: [q1.options[1]!.id], text: null, points: 2 },
      { questionId: q2.id, optionIds: [q2.options[0]!.id], text: null, points: 0 },
      { questionId: q3.id, optionIds: [q3.options[0]!.id], text: null, points: 1 },
      { questionId: q4.id, optionIds: [], text: 'Weil ein falscher Laut die Bedeutung verändern kann.', points: null },
    ],
  });
  // Fatima (Schwesternkreis) ist schon bewertet: so zeigt die Abgabenliste zwei Kreise.
  const fatima = others[1]!;
  makharidschQuiz.submissions.push({
    id: uid(), userId: fatima.id, displayName: fatima.displayName, username: fatima.username, status: 'Graded', score: 7, maxScore: 8, submittedAt: t, gradedAt: t,
    answers: [
      { questionId: q1.id, optionIds: [q1.options[1]!.id], text: null, points: 2 },
      { questionId: q2.id, optionIds: [q2.options[0]!.id, q2.options[1]!.id], text: null, points: 2 },
      { questionId: q3.id, optionIds: [q3.options[0]!.id], text: null, points: 1 },
      { questionId: q4.id, optionIds: [], text: 'Damit die Bedeutung der Worte erhalten bleibt.', points: 2 },
    ],
  });
  // Hinweise: einer für den Schwesternkreis (läuft nach einer Woche ab), ein Termin im Tajwid-Kurs.
  const inDays = (d: number, hour = 10) => {
    const x = new Date(Date.now() + d * 86_400_000);
    x.setHours(hour, 0, 0, 0);
    return x.toISOString();
  };
  const notices: StoredNotice[] = [
    { id: uid(), courseId: null, circleId: sisters.id, title: 'Diese Woche fällt der Kreis aus', body: 'Wir treffen uns wieder am Samstag in einer Woche, in shā’ Allāh.', dueAt: null, expiresAt: inDays(7, 23), createdById: teacher.id, createdAt: t, version: version() },
    { id: uid(), courseId: tajwid.id, circleId: null, title: 'Mushaf mitbringen', body: 'Für die Übung zu den Artikulationsstellen bitte den eigenen Mushaf mitbringen.', dueAt: inDays(4), expiresAt: inDays(5), createdById: teacher.id, createdAt: t, version: version() },
  ];
  return {
    clientErrors: [],
    notices,
    images: [sampleQuestionImage],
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
  state.notices ??= [];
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
      .map((s) => publicSection(s, u, manage)),
    banner: c.banner,
  };
}

const maxScore = (q: StoredQuiz) => q.questions.reduce((sum, x) => sum + x.points, 0);

/** Abschlusstest-Optionen mit Standardwerten (ältere gespeicherte Quizze kennen sie nicht). */
const quizOptions = (q: StoredQuiz): QuizOptions => ({ timeLimitMinutes: q.timeLimitMinutes ?? null, shuffleQuestions: q.shuffleQuestions ?? false, maxAttempts: q.maxAttempts ?? 1, passPercent: q.passPercent ?? null, resultAfterDue: q.resultAfterDue ?? false });
const attemptOf = (s: StoredSubmission) => s.attempt ?? 1;
/** Beste Abgabe: höchste Punktzahl, bei Gleichstand der spätere Versuch. */
const bestOf = (list: StoredSubmission[]) => [...list].sort((a, b) => b.score - a.score || attemptOf(b) - attemptOf(a))[0] ?? null;

function quizSummary(q: StoredQuiz, u: StoredUser, manage: boolean): QuizSummary {
  const best = bestOf(q.submissions.filter((x) => x.userId === u.id));
  const o = quizOptions(q);
  const hidden = !manage && !!best && rules.isResultHidden(o.resultAfterDue, q.dueAt);
  const mine = best ? (hidden ? { ...best, score: 0, status: 'AwaitingReview' as const } : best) : undefined;
  return {
    id: q.id, title: q.title, required: q.required, dueAt: q.dueAt, visible: q.visible, questionCount: q.questions.length, maxScore: maxScore(q),
    mySubmission: mine ? { status: mine.status, score: mine.score, maxScore: mine.maxScore, submittedAt: mine.submittedAt, resultHidden: hidden, passed: !hidden && mine.status === 'Graded' ? rules.passed(o.passPercent, mine.score, mine.maxScore) : null } : null,
    submissionCount: manage ? q.submissions.length : null,
    awaitingReviewCount: manage ? q.submissions.filter((x) => x.status === 'AwaitingReview').length : null,
  };
}

function publicSection(s: StoredSection, u: StoredUser, manage: boolean): Section {
  return {
    ...s,
    materials: [...s.materials].sort((a, b) => a.position - b.position).map(publicMaterial),
    quizzes: [...s.quizzes].sort((a, b) => a.position - b.position).filter((q) => manage || q.visible).map((q) => quizSummary(q, u, manage)),
  };
}

function summary(c: StoredCourse, u: StoredUser): CourseSummary {
  const d = detail(c, u);
  return {
    id: d.id, title: d.title, description: d.description, status: d.status, myRole: d.myRole, teachers: d.teachers, studentCount: d.studentCount,
    sectionCount: d.sections.length, updatedAt: d.updatedAt, audience: d.audience, circles: d.circles, banner: d.banner,
  };
}

/** Zielgruppe prüfen wie im Backend; gibt Fehler oder die Kreis-IDs zurück. */
function audienceOf(body: Record<string, unknown>, fallback: { audience: CourseAudience; circleIds: string[] }): { error: Response } | { audience: CourseAudience; circleIds: string[] } {
  if (body.audience === undefined || body.audience === null) return fallback;
  const audience = body.audience as CourseAudience;
  if (!['Enrolled', 'Circles'].includes(audience)) return { error: problem(400, 'Unbekannte Zielgruppe.') };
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
type Ctx = { method: string; path: string; query: URLSearchParams; body: Record<string, unknown>; headers: Record<string, string>; file?: FormFile; files?: Record<string, FormFile> };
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

// Kein PUT /me/circle: den eigenen Kreis ordnen Lehrkräfte und Admins zu (wie im Backend).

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
  db().notices = db().notices.filter((n) => n.circleId !== c.id);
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
    sections: [{ id: uid(), title: 'Allgemeines', summary: '', position: 0, visible: true, version: version(), materials: [], quizzes: [] }],
    audience: target.audience, circleIds: target.circleIds, banner: { color: null, imageUrl: null },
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
  db().notices = db().notices.filter((n) => n.courseId !== c.id);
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
    audience: target.audience, circleIds: target.circleIds, banner: { ...c.banner },
    sections: c.sections.map((s) => {
      const sectionId = uid();
      return {
        ...s, id: sectionId, version: version(),
        materials: s.materials.map((m) => ({ ...m, id: uid(), version: version(), updatedAt: t })),
        // Quizze ohne Abgaben übernehmen (wie im Backend).
        quizzes: s.quizzes.map((q) => ({
          ...q, id: uid(), sectionId, version: version(), submissions: [],
          questions: q.questions.map((x) => ({ ...x, id: uid(), options: x.options.map((o) => ({ ...o, id: uid() })) })),
        })),
      };
    }),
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
  const s: StoredSection = { id: uid(), title: String(body.title).trim(), summary: String(body.summary ?? '').trim(), position: Math.max(-1, ...c.sections.map((x) => x.position)) + 1, visible: body.visible !== false, version: version(), materials: [], quizzes: [] };
  c.sections.push(s);
  touch(c);
  save();
  return json(201, publicSection(s, u, true));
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
  return json(200, [...c.sections].sort((a, b) => a.position - b.position).map((x) => publicSection(x, u, true)));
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
  return json(200, publicSection(s, u, true));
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
// ---------- Kursbanner ----------
const withBanner = (handler: (ctx: Ctx, c: StoredCourse, u: StoredUser) => Response) =>
  withCourse((ctx, c, u) => {
    if (!requireEdit(c, u)) return forbidden();
    if (!versionOk(ctx, c.version)) return conflict();
    return handler(ctx, c, u);
  });
route('PUT', '/courses/:id/banner', withBanner(({ body }, c, u) => {
  const color = body.color === null || body.color === undefined ? null : String(body.color).toUpperCase();
  if (color !== null && !(courseAccents as readonly string[]).includes(color)) return problem(400, 'Bitte eine Farbe aus der Auswahl nehmen.');
  c.banner = { ...c.banner, color };
  touch(c);
  save();
  return json(200, detail(c, u));
}));
route('POST', '/courses/:id/banner/image', withBanner((ctx, c, u) => {
  if (!ctx.file) return problem(400, 'Bitte ein Bild auswählen.');
  const error = bannerImageError(ctx.file.name, ctx.file.size);
  if (error) return problem(400, error);
  c.banner = { ...c.banner, imageUrl: ctx.file.url };
  touch(c);
  save();
  return json(200, detail(c, u));
}));
route('DELETE', '/courses/:id/banner/image', withBanner((_ctx, c, u) => {
  c.banner = { ...c.banner, imageUrl: null };
  touch(c);
  save();
  return json(200, detail(c, u));
}));

// ---------- Quizze ----------
route('POST', '/courses/:id/quiz-images', withCourse((ctx, c, u) => {
  if (!requireEdit(c, u)) return forbidden();
  if (!ctx.file) return problem(400, 'Bitte ein Bild auswählen.');
  const error = bannerImageError(ctx.file.name, ctx.file.size);
  if (error) return problem(400, error);
  const image: StoredImage = { id: uid(), courseId: c.id, url: ctx.file.url, fileName: ctx.file.name };
  (db().images ??= []).push(image);
  save();
  return json(201, { id: image.id, url: image.url, fileName: image.fileName });
}));
type QuizCtx = { c: StoredCourse; s: StoredSection; q: StoredQuiz; u: StoredUser; manage: boolean };
const withQuiz = (handler: (ctx: Ctx, x: QuizCtx, params: string[]) => Response) =>
  withCourse((ctx, c, u, params) => {
    const manage = rules.canManage(u.role, membership(c.id, u.id));
    for (const s of c.sections) {
      const q = s.quizzes.find((x) => x.id === params[1]);
      if (q && rules.canSeeQuiz(manage, s.visible, q.visible)) return handler(ctx, { c, s, q, u, manage }, params);
    }
    return problem(404, 'Quiz nicht gefunden.');
  });

/** Wie das Backend: Kreis aus dem aktuellen, bestätigten Kreis der Person. */
function withCircle(s: StoredSubmission): Submission {
  const user = db().users.find((x) => x.id === s.userId);
  const circle = user?.circleStatus === 'Confirmed' ? db().circles.find((c) => c.id === user.circleId) : undefined;
  return { ...s, attempt: attemptOf(s), answers: s.answers.map((a) => ({ ...a, fileName: a.fileName ?? null, fileSize: a.fileSize ?? null, fileUrl: a.fileUrl ?? null })), circleId: circle?.id ?? null, circleName: circle?.name ?? null };
}

/** Wie das Backend: vor der Abgabe bleiben Lösungen verborgen (Lücken, Kurzantwort, rechte Seite der Zuordnung). */
function questionDto(x: StoredQuestion, reveal: boolean): Question {
  const choices = x.kind === 'Matching' ? [...new Set(x.options.map((o) => splitPair(o.text)?.right ?? ''))].sort((a, b) => a.localeCompare(b, 'de')) : [];
  const shown = !reveal && x.kind === 'Ordering' ? [...x.options].sort((a, b) => a.id.localeCompare(b.id)) : x.options;
  const text = (o: { text: string }) => (reveal ? o.text : x.kind === 'Cloze' || x.kind === 'ShortAnswer' ? '' : x.kind === 'Matching' ? (splitPair(o.text)?.left ?? o.text) : o.text);
  const image = x.imageId ? db().images?.find((i) => i.id === x.imageId) : undefined;
  return { ...x, imageId: image?.id ?? null, imageUrl: image?.url ?? null, sampleAnswer: reveal ? x.sampleAnswer : null, choices, options: shown.map((o) => ({ ...o, text: text(o), isCorrect: reveal ? o.isCorrect : null })) };
}

/** Feste, je Person und Versuch andere Reihenfolge (wie ShuffleKey im Backend, nur nicht dieselben Werte). */
function shuffleKey(userId: string, attempt: number, itemId: string) {
  let h = 2166136261;
  for (const ch of `${userId}|${attempt}|${itemId}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

function quizDetail({ c, q, u, manage }: QuizCtx): QuizDetail {
  const o = quizOptions(q);
  const all = q.submissions.filter((x) => x.userId === u.id);
  const mine = bestOf(all);
  const used = all.length;
  const attemptsLeft = used < o.maxAttempts;
  const hidden = !manage && !!mine && rules.isResultHidden(o.resultAfterDue, q.dueAt);
  const reveal = rules.areSolutionsVisible(manage, !!mine, hidden, attemptsLeft);
  const attempt = Math.min(used + 1, o.maxAttempts);
  const startedAt = manage || !attemptsLeft ? null : (q.starts?.find((x) => x.userId === u.id && x.attempt === used + 1)?.startedAt ?? null);
  const shuffle = !manage && o.shuffleQuestions;
  const ordered = shuffle ? [...q.questions].sort((a, b) => shuffleKey(u.id, attempt, a.id) - shuffleKey(u.id, attempt, b.id)) : q.questions;
  const questions = ordered.map((x) => {
    const dto = questionDto(x, reveal);
    return shuffle && !reveal && (x.kind === 'SingleChoice' || x.kind === 'MultipleChoice') ? { ...dto, options: [...dto.options].sort((a, b) => shuffleKey(u.id, attempt, a.id) - shuffleKey(u.id, attempt, b.id)) } : dto;
  });
  let dto = mine ? withCircle(mine) : null;
  if (dto && hidden) dto = { ...dto, score: 0, status: 'AwaitingReview', answers: dto.answers.map((a) => ({ ...a, points: null })) };
  else if (dto && !reveal) dto = { ...dto, answers: dto.answers.map((a) => ({ ...a, points: null })) };
  return {
    id: q.id, sectionId: q.sectionId, title: q.title, description: q.description, required: q.required, dueAt: q.dueAt, visible: q.visible, maxScore: maxScore(q),
    questions,
    canManage: manage, canSubmit: rules.canSubmitQuiz(manage, c.status, q.visible, q.dueAt, !attemptsLeft), hasSubmissions: manage && q.submissions.length > 0,
    mySubmission: dto, version: q.version,
    ...o, attemptsUsed: used, startedAt, resultHidden: hidden, solutionsVisible: reveal,
    passed: mine && !hidden && mine.status === 'Graded' ? rules.passed(o.passPercent, mine.score, mine.maxScore) : null,
  };
}

/** Eingaben prüfen wie im Backend; questions null = Fragen unverändert. */
function readQuiz(body: Record<string, unknown>, requireQuestions: boolean): { error: Response } | { title: string; description: string; required: boolean; dueAt: string | null; visible: boolean; questions: StoredQuestion[] | null } & QuizOptions {
  const title = String(body.title ?? '');
  const titleError = quizTitleError(title);
  if (titleError) return { error: problem(400, titleError) };
  const description = String(body.description ?? '').trim();
  if (description.length > limits.quizDescriptionMax) return { error: problem(400, `Die Beschreibung darf höchstens ${limits.quizDescriptionMax} Zeichen haben.`) };
  const raw = body.questions as { kind: QuestionKind; prompt?: string; points?: number; options?: { text?: string; correct?: boolean }[]; sampleAnswer?: string | null; imageId?: string | null }[] | null | undefined;
  let questions: StoredQuestion[] | null = null;
  if (raw === null || raw === undefined) {
    if (requireQuestions) return { error: problem(400, 'Bitte mindestens eine Frage anlegen.') };
  } else {
    if (raw.length === 0) return { error: problem(400, 'Bitte mindestens eine Frage anlegen.') };
    if (raw.length > limits.questionsMax) return { error: problem(400, `Höchstens ${limits.questionsMax} Fragen je Quiz.`) };
    for (const [i, x] of raw.entries()) {
      const options = (x.options ?? []).map((o) => ({ text: String(o.text ?? ''), correct: !!o.correct }));
      const e = questionError(i + 1, x.kind, String(x.prompt ?? ''), x.points ?? 1, options);
      if (e) return { error: problem(400, e) };
    }
    questions = raw.map((x) => ({
      id: uid(), kind: x.kind, prompt: String(x.prompt).trim(), points: x.points ?? 1, imageId: x.imageId ?? null,
      sampleAnswer: isManualKind(x.kind) && x.sampleAnswer?.trim() ? x.sampleAnswer.trim() : null,
      options: x.kind === 'Text' || isFileKind(x.kind) ? [] : (x.options ?? []).map((o) => ({ id: uid(), text: String(o.text).trim(), isCorrect: !!o.correct || ['Cloze', 'Matching', 'Ordering', 'ShortAnswer'].includes(x.kind) })),
    }));
  }
  const dueAt = (body.dueAt as string | null) ?? null;
  const options = { timeLimitMinutes: (body.timeLimitMinutes as number | null | undefined) ?? null, shuffleQuestions: !!body.shuffleQuestions, maxAttempts: (body.maxAttempts as number | null | undefined) ?? 1, passPercent: (body.passPercent as number | null | undefined) ?? null, resultAfterDue: !!body.resultAfterDue };
  const optionsProblem = quizOptionsError({ ...options, dueAt });
  if (optionsProblem) return { error: problem(400, optionsProblem) };
  return { title: title.trim(), description, required: !!body.required, dueAt, visible: body.visible !== false, questions, ...options };
}

route('POST', '/courses/:id/sections/:id/quizzes', withSection(({ body }, c, s, u) => {
  const input = readQuiz(body, true);
  if ('error' in input) return input.error;
  const q: StoredQuiz = { ...input, questions: input.questions!, id: uid(), sectionId: s.id, position: Math.max(-1, ...s.quizzes.map((x) => x.position)) + 1, version: version(), submissions: [] };
  s.quizzes.push(q);
  touch(c);
  save();
  return json(201, quizDetail({ c, s, q, u, manage: true }));
}));
route('GET', '/courses/:id/quizzes/:id', withQuiz((_ctx, x) => json(200, quizDetail(x))));
route('PUT', '/courses/:id/quizzes/:id', withQuiz((ctx, x) => {
  if (!requireEdit(x.c, x.u)) return forbidden();
  if (!versionOk(ctx, x.q.version)) return conflict();
  const input = readQuiz(ctx.body, false);
  if ('error' in input) return input.error;
  if (input.questions && x.q.submissions.length > 0) return problem(400, 'Es gibt schon Abgaben. Fragen lassen sich nicht mehr ändern; Titel, Frist, Pflicht und Sichtbarkeit schon.');
  Object.assign(x.q, { title: input.title, description: input.description, required: input.required, dueAt: input.dueAt, visible: input.visible, timeLimitMinutes: input.timeLimitMinutes, shuffleQuestions: input.shuffleQuestions, maxAttempts: input.maxAttempts, passPercent: input.passPercent, resultAfterDue: input.resultAfterDue, version: version() });
  if (input.questions) x.q.questions = input.questions;
  touch(x.c);
  save();
  return json(200, quizDetail(x));
}));
route('DELETE', '/courses/:id/quizzes/:id', withQuiz((_ctx, x) => {
  if (!requireEdit(x.c, x.u)) return forbidden();
  x.s.quizzes = x.s.quizzes.filter((q) => q !== x.q);
  touch(x.c);
  save();
  return json(204);
}));
route('POST', '/courses/:id/quizzes/:id/submissions', withQuiz(({ body, files }, x) => {
  const { q, u } = x;
  if (x.manage) return problem(400, 'Als Kursleitung kannst du das Quiz ansehen, aber nicht abgeben.');
  const o = quizOptions(q);
  const used = q.submissions.filter((s) => s.userId === u.id).length;
  if (used >= o.maxAttempts) return problem(409, o.maxAttempts === 1 ? 'Du hast dieses Quiz schon abgegeben.' : 'Du hast alle Versuche aufgebraucht.');
  const attempt = used + 1;
  if (o.timeLimitMinutes !== null) {
    const start = q.starts?.find((s) => s.userId === u.id && s.attempt === attempt);
    if (!start) return problem(400, 'Bitte den Test zuerst starten.');
    if (rules.isTimeUp(o.timeLimitMinutes, start.startedAt)) return problem(400, 'Die Zeit ist abgelaufen. Diese Abgabe wird nicht mehr angenommen.');
  }
  if (rules.isOverdue(q.dueAt)) return problem(400, 'Die Frist ist abgelaufen. Eine Abgabe ist nicht mehr möglich.');
  if (!rules.canSubmitQuiz(false, x.c.status, q.visible, q.dueAt, false)) return problem(400, 'Dieses Quiz nimmt gerade keine Abgaben an.');
  // Mit Dateien kommt die Abgabe als Formular: „answers“ ist dann ein JSON-Text.
  const rawAnswers = typeof body.answers === 'string' ? (JSON.parse(body.answers) as unknown) : body.answers;
  const given = new Map(((rawAnswers as { questionId: string; optionIds?: string[]; text?: string }[] | undefined) ?? []).map((a) => [a.questionId, a]));
  if ([...given.keys()].some((id) => !q.questions.some((qq) => qq.id === id))) return problem(400, 'Die Fragen haben sich geändert. Bitte das Quiz neu laden.');
  const answers: StoredAnswer[] = [];
  for (const question of q.questions) {
    const a = given.get(question.id);
    const selected = [...new Set(a?.optionIds ?? [])];
    if (selected.some((o) => !question.options.some((opt) => opt.id === o))) return problem(400, 'Die Fragen haben sich geändert. Bitte das Quiz neu laden.');
    if ((question.kind === 'SingleChoice' || question.kind === 'TrueFalse') && selected.length > 1) return problem(400, 'Bitte nur eine Antwort wählen.');
    const text = ['Text', 'ShortAnswer', 'Cloze', 'Matching'].includes(question.kind) ? (a?.text ?? '').trim() : '';
    if (text.length > limits.answerTextMax) return problem(400, `Die Antwort darf höchstens ${limits.answerTextMax} Zeichen haben.`);
    if (question.kind === 'Ordering' && selected.length !== 0 && selected.length !== question.options.length) return problem(400, 'Bitte alle Einträge ordnen.');
    let upload: FormFile | undefined;
    if (isFileKind(question.kind)) {
      upload = files?.['file_' + question.id.replaceAll('-', '')];
      const problemText = upload ? (question.kind === 'Audio' ? audioAnswerError(upload.name, upload.size) : fileError(upload.name, upload.size)) : undefined;
      if (problemText) return problem(400, `„${question.prompt.slice(0, 40)}“: ${problemText}`);
    }
    const points = scoreAnswer(question.kind, question.points, question.options, selected, upload ? upload.name : text);
    answers.push({ questionId: question.id, optionIds: selected, text: text || null, points, ...(upload ? { fileName: upload.name, fileSize: upload.size, fileUrl: upload.url } : {}) });
  }
  const submission: StoredSubmission = {
    id: uid(), userId: u.id, displayName: u.displayName, username: u.username, attempt, submittedAt: now(), gradedAt: null, maxScore: maxScore(q), answers,
    score: answers.reduce((sum, a) => sum + (a.points ?? 0), 0), status: answers.some((a) => a.points === null) ? 'AwaitingReview' : 'Graded',
  };
  q.submissions.push(submission);
  save();
  return json(200, quizDetail(x));
}));
route('POST', '/courses/:id/quizzes/:id/start', withQuiz((_ctx, x) => {
  const { q, u } = x;
  if (x.manage) return problem(400, 'Als Kursleitung kannst du das Quiz ansehen, aber nicht starten.');
  const o = quizOptions(q);
  const mineAll = () => q.submissions.filter((s) => s.userId === u.id);
  if (!rules.canSubmitQuiz(false, x.c.status, q.visible, q.dueAt, mineAll().length >= o.maxAttempts)) return problem(400, 'Dieses Quiz nimmt gerade keine Abgaben an.');
  q.starts ??= [];
  let attempt = mineAll().length + 1;
  const old = q.starts.find((s) => s.userId === u.id && s.attempt === attempt);
  if (old && rules.isTimeUp(o.timeLimitMinutes, old.startedAt)) {
    // Zeit abgelaufen ohne Abgabe: der Versuch verfällt mit 0 Punkten.
    q.submissions.push({ id: uid(), userId: u.id, displayName: u.displayName, username: u.username, attempt, submittedAt: new Date(new Date(old.startedAt).getTime() + (o.timeLimitMinutes ?? 0) * 60_000).toISOString(), gradedAt: null, maxScore: maxScore(q), answers: [], score: 0, status: 'Graded' });
    if (attempt >= o.maxAttempts) { save(); return problem(409, 'Die Zeit ist abgelaufen und es gibt keinen weiteren Versuch.'); }
    attempt += 1;
  }
  if (!q.starts.some((s) => s.userId === u.id && s.attempt === attempt)) q.starts.push({ userId: u.id, attempt, startedAt: now() });
  save();
  return json(200, quizDetail(x));
}));
route('GET', '/courses/:id/quizzes/:id/submissions', withQuiz((_ctx, x) => {
  if (!x.manage) return forbidden();
  return json(200, [...x.q.submissions].sort((a, b) => a.status.localeCompare(b.status) || a.displayName.localeCompare(b.displayName)).map(withCircle));
}));
route('PUT', '/courses/:id/quizzes/:id/submissions/:id/grades', withQuiz(({ body }, x, params) => {
  if (!x.manage) return forbidden();
  const sub = x.q.submissions.find((s) => s.id === params[2]);
  if (!sub) return problem(404, 'Abgabe nicht gefunden.');
  for (const g of (body.grades as { questionId: string; points: number }[] | undefined) ?? []) {
    const question = x.q.questions.find((qq) => qq.id === g.questionId);
    const answer = sub.answers.find((a) => a.questionId === g.questionId);
    if (!question || !answer) return problem(400, 'Unbekannte Frage.');
    if (!isManualKind(question.kind)) return problem(400, 'Diese Frage wird automatisch bewertet.');
    if (!Number.isInteger(g.points) || g.points < 0 || g.points > question.points) return problem(400, `0 bis ${question.points} Punkte.`);
    answer.points = g.points;
  }
  sub.score = sub.answers.reduce((sum, a) => sum + (a.points ?? 0), 0);
  sub.status = sub.answers.some((a) => a.points === null) ? 'AwaitingReview' : 'Graded';
  sub.gradedAt = now();
  save();
  return json(200, withCircle(sub));
}));

// ---------- Hinweise und Fristen ----------
function noticeDto(n: StoredNotice, canEdit: boolean): Notice {
  const creator = db().users.find((x) => x.id === n.createdById);
  return {
    id: n.id, title: n.title, body: n.body, dueAt: n.dueAt, expiresAt: n.expiresAt,
    courseId: n.courseId, courseTitle: n.courseId ? (db().courses.find((c) => c.id === n.courseId)?.title ?? null) : null,
    circleId: n.circleId, circleName: n.circleId ? (db().circles.find((c) => c.id === n.circleId)?.name ?? null) : null,
    createdBy: creator?.displayName ?? 'Unbekannt', createdAt: n.createdAt, version: n.version, canEdit, expired: !rules.isNoticeActive(n.expiresAt),
  };
}
const byDue = (a: StoredNotice, b: StoredNotice) => (a.dueAt ?? '9999').localeCompare(b.dueAt ?? '9999') || b.createdAt.localeCompare(a.createdAt);
function readNotice(body: Record<string, unknown>): { error: Response } | { title: string; body: string; dueAt: string | null; expiresAt: string | null } {
  const title = String(body.title ?? '').trim();
  const text = String(body.body ?? '').trim();
  const dueAt = (body.dueAt as string | null) ?? null;
  const expiresAt = (body.expiresAt as string | null) ?? null;
  if (title.length < 3) return { error: problem(400, 'Der Titel braucht mindestens 3 Zeichen.') };
  if (title.length > 120) return { error: problem(400, 'Der Titel darf höchstens 120 Zeichen haben.') };
  if (text.length > 2000) return { error: problem(400, 'Der Text darf höchstens 2000 Zeichen haben.') };
  if (expiresAt && new Date(expiresAt).getTime() <= Date.now()) return { error: problem(400, 'Das Ablaufdatum muss in der Zukunft liegen.') };
  if (expiresAt && dueAt && new Date(expiresAt).getTime() < new Date(dueAt).getTime()) return { error: problem(400, 'Das Ablaufdatum darf nicht vor dem Termin liegen.') };
  return { title, body: text, dueAt, expiresAt };
}
function createNotice(body: Record<string, unknown>, u: StoredUser, target: { courseId: string | null; circleId: string | null }) {
  const input = readNotice(body);
  if ('error' in input) return input.error;
  const n: StoredNotice = { id: uid(), ...target, ...input, createdById: u.id, createdAt: now(), version: version() };
  db().notices.push(n);
  save();
  return json(201, noticeDto(n, true));
}
/** Wie LoadForEditAsync im Backend: Fremde erfahren nichts (404). */
function noticeForEdit(id: string, u: StoredUser): { error: Response } | { n: StoredNotice } {
  const n = db().notices.find((x) => x.id === id);
  if (!n) return { error: problem(404, 'Hinweis nicht gefunden.') };
  if (n.courseId) {
    const c = db().courses.find((x) => x.id === n.courseId);
    if (!c || !canSee(c, u)) return { error: problem(404, 'Hinweis nicht gefunden.') };
    if (!rules.canPostNoticeToCourse(u.role, membership(c.id, u.id), c.status)) return { error: problem(403, 'Hinweise ändert die Kursleitung.') };
    return { n };
  }
  if (!rules.canPostNoticeToCircle(u.role)) return { error: problem(404, 'Hinweis nicht gefunden.') };
  return { n };
}

route('GET', '/agenda', signedIn((_ctx, _p, u) => {
  const t = new Date();
  const mine = db().courses.filter((c) => canSee(c, u) && (membership(c.id, u.id) !== null || reachesUser(c, u)));
  const ids = new Set(mine.map((c) => c.id));
  const circleId = u.circleStatus === 'Confirmed' ? u.circleId : null;
  const notices = db().notices
    .filter((n) => ((n.courseId && ids.has(n.courseId)) || (circleId && n.circleId === circleId)) && rules.isNoticeActive(n.expiresAt, t))
    .sort(byDue)
    .slice(0, 30)
    .map((n) => {
      const c = n.courseId ? mine.find((x) => x.id === n.courseId) : undefined;
      return noticeDto(n, c ? rules.canPostNoticeToCourse(u.role, membership(c.id, u.id), c.status) : rules.canPostNoticeToCircle(u.role));
    });
  const deadlines = mine
    .filter((c) => c.status === 'Published')
    .flatMap((c) => {
      const manage = rules.canManage(u.role, membership(c.id, u.id));
      return c.sections.flatMap((s) =>
        s.quizzes
          .filter((q) => q.dueAt && new Date(q.dueAt).getTime() > t.getTime() && rules.canSeeQuiz(manage, s.visible, q.visible))
          .map((q) => ({ q, c, manage, submitted: q.submissions.some((x) => x.userId === u.id) })),
      );
    })
    .filter((x) => x.manage || !x.submitted)
    .sort((a, b) => a.q.dueAt!.localeCompare(b.q.dueAt!))
    .slice(0, 30)
    .map(({ q, c, manage, submitted }) => ({ quizId: q.id, quizTitle: q.title, courseId: c.id, courseTitle: c.title, dueAt: q.dueAt!, required: q.required, submitted, manage }));
  return json(200, { notices, deadlines });
}));
route('GET', '/courses/:id/notices', withCourse((_ctx, c, u) => {
  const canPost = rules.canPostNoticeToCourse(u.role, membership(c.id, u.id), c.status);
  return json(200, db().notices.filter((n) => n.courseId === c.id && (canPost || rules.isNoticeActive(n.expiresAt))).sort(byDue).map((n) => noticeDto(n, canPost)));
}));
route('POST', '/courses/:id/notices', withCourse(({ body }, c, u) => {
  if (!rules.canPostNoticeToCourse(u.role, membership(c.id, u.id), c.status)) return problem(403, 'Hinweise schreibt die Kursleitung.');
  return createNotice(body, u, { courseId: c.id, circleId: null });
}));
route('GET', '/circles/:id/notices', signedIn((_ctx, params, u) => {
  const circle = db().circles.find((x) => x.id === params[0]);
  const member = u.circleId === params[0] && u.circleStatus === 'Confirmed';
  if (!circle || !rules.canSeeCircleNotice(u.role, member)) return problem(404, 'Kreis nicht gefunden.');
  const canPost = rules.canPostNoticeToCircle(u.role);
  return json(200, db().notices.filter((n) => n.circleId === circle.id && (canPost || rules.isNoticeActive(n.expiresAt))).sort(byDue).map((n) => noticeDto(n, canPost)));
}));
route('POST', '/circles/:id/notices', signedIn(({ body }, params, u) => {
  if (!rules.canPostNoticeToCircle(u.role)) return problem(403, 'Kreis-Hinweise schreiben Lehrkräfte.');
  if (!db().circles.some((x) => x.id === params[0])) return problem(404, 'Kreis nicht gefunden.');
  return createNotice(body, u, { courseId: null, circleId: params[0]! });
}));
route('PUT', '/notices/:id', signedIn((ctx, params, u) => {
  const found = noticeForEdit(params[0]!, u);
  if ('error' in found) return found.error;
  if (!versionOk(ctx, found.n.version)) return conflict();
  const input = readNotice(ctx.body);
  if ('error' in input) return input.error;
  Object.assign(found.n, input, { version: version() });
  save();
  return json(200, noticeDto(found.n, true));
}));
route('DELETE', '/notices/:id', signedIn((_ctx, params, u) => {
  const found = noticeForEdit(params[0]!, u);
  if ('error' in found) return found.error;
  db().notices = db().notices.filter((x) => x !== found.n);
  save();
  return json(204);
}));

// ---------- Teilnehmer-Vorschläge ----------
route('GET', '/users/search', teacherOnly(({ query }) => {
  const q = (query.get('q') ?? '').trim().toLowerCase().slice(0, 100);
  if (!q) return json(200, []);
  const starts = (x: StoredUser) => x.displayName.toLowerCase().startsWith(q) || x.username.startsWith(q);
  const list = db().users
    .filter((x) => !x.disabled && (x.username.includes(q) || x.displayName.toLowerCase().includes(q)))
    .sort((a, b) => Number(starts(b)) - Number(starts(a)) || a.displayName.localeCompare(b.displayName))
    .slice(0, 10)
    .map((x) => ({ id: x.id, username: x.username, displayName: x.displayName, role: x.role, circleId: x.circleId, circleName: db().circles.find((c) => c.id === x.circleId)?.name ?? null, circleStatus: x.circleStatus }));
  return json(200, list);
}));

// ---------- Fehlerprotokoll ----------
route('POST', '/client-errors', signedIn(({ body }, _p, u) => {
  const entries = (body.entries as Partial<ClientErrorEntry>[] | undefined) ?? [];
  if (entries.length === 0 || entries.length > 20) return problem(400, '1 bis 20 Einträge je Anfrage.');
  const received = now();
  for (const e of entries) {
    db().clientErrors.unshift({
      id: uid(), at: e.at ?? received, receivedAt: received, userId: u.id, userName: u.displayName, role: u.role,
      source: ['render', 'unhandled', 'api', 'action'].includes(e.source ?? '') ? e.source! : 'unhandled', name: String(e.name ?? 'Error').slice(0, 100),
      message: String(e.message ?? 'Unbekannter Fehler').slice(0, 500), stack: e.stack ?? null, componentStack: e.componentStack ?? null, fatal: !!e.fatal,
      action: e.action ?? null, status: e.status ?? null, platform: String(body.platform ?? '') || null, appVersion: String(body.appVersion ?? '') || null,
    });
  }
  db().clientErrors = db().clientErrors.slice(0, 2000);
  save();
  return json(204);
}));
route('GET', '/client-errors', adminOnly(({ query }) => json(200, db().clientErrors.slice(0, Math.min(1000, Math.max(1, Number(query.get('limit') ?? 200)))))));
route('DELETE', '/client-errors', adminOnly(() => {
  db().clientErrors = [];
  save();
  return json(204);
}));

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
  let files: Record<string, FormFile> | undefined;
  if (typeof FormData !== 'undefined' && init.body instanceof FormData) ({ body, file, files } = await readForm(init.body));
  await new Promise((r) => setTimeout(r, latency ?? (process.env.NODE_ENV === 'test' ? 0 : 150)));
  for (const [m, re, handler] of routes) {
    if (m !== method) continue;
    const match = re.exec(path);
    if (match) return handler({ method, path, query: url.searchParams, body, headers, file, files }, match.slice(1));
  }
  return problem(404, 'Nicht gefunden.');
}

/** Kleine Dateien als Datenadresse, damit sie das Neuladen der Vorschau überstehen (Speicher des Browsers ist begrenzt). */
const INLINE_LIMIT = 1_500_000;
async function blobUrl(blob: Blob): Promise<string> {
  if (blob.size <= INLINE_LIMIT && typeof FileReader !== 'undefined')
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve('about:blank');
      reader.readAsDataURL(blob);
    });
  return typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' ? URL.createObjectURL(blob) : 'about:blank';
}

/** Formular lesen: im Browser mit entries(), in React Native über getParts() ({ uri, name, type }). */
async function readForm(form: FormData): Promise<{ body: Record<string, unknown>; file?: FormFile; files: Record<string, FormFile> }> {
  const body: Record<string, unknown> = {};
  const files: Record<string, FormFile> = {};
  const rn = form as unknown as { getParts?: () => { fieldName: string; string?: string; uri?: string; name?: string; size?: number }[] };
  if (typeof rn.getParts === 'function') {
    // Die Größe kennt nur der Picker; in der Vorschau-App reicht eine Schätzung > 0.
    for (const p of rn.getParts()) {
      if (p.uri) files[p.fieldName] = { name: p.name ?? 'datei', size: p.size ?? 1, url: p.uri };
      else if (p.string !== undefined) body[p.fieldName] = p.string;
    }
  } else {
    for (const [name, entry] of form.entries()) {
      if (typeof entry === 'string') body[name] = entry;
      else {
        const blob = entry as Blob & { name?: string };
        files[name] = { name: blob.name ?? 'datei', size: blob.size, url: await blobUrl(blob) };
      }
    }
  }
  return { body, file: files.file, files };
}
