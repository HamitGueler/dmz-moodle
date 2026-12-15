import type { CircleStatus, CourseAudience, CourseRole, CourseStatus, UserRole } from '../data/types';

/**
 * Kursregeln, gespiegelt aus dem Backend (DmzMoodle.Domain/CourseAccess.cs). Maßgeblich ist
 * immer der Server: Die App nutzt die Rechte, die er je Kurs mitliefert (permissions).
 * Diese Kopie dient nur dem Vorschau-Server und wird gegen dieselben Fälle getestet.
 */
export const canCreateCourse = (role: UserRole) => role === 'Teacher' || role === 'Admin';

/** Sehen: Admin, Lehrkräfte, Eingeschriebene außer bei Entwürfen, sonst nur veröffentlichte Kurse der eigenen Zielgruppe. */
export const canView = (role: UserRole, membership: CourseRole | null, status: CourseStatus, reachesUser = false) =>
  role === 'Admin' || membership === 'Teacher' || (membership === 'Student' && status !== 'Draft') || (reachesUser && status === 'Published');

/** Nur Kreiskurse erreichen Konten ohne Schlüssel, und nur bestätigte Mitglieder eines der Kreise. */
export const reaches = (audience: CourseAudience, circleStatus: CircleStatus, userCircleIsCourseCircle: boolean) =>
  audience === 'Circles' && circleStatus === 'Confirmed' && userCircleIsCourseCircle;

export const canManageCircles = (role: UserRole) => role === 'Admin';
export const canAssignCircles = (role: UserRole) => role === 'Teacher' || role === 'Admin';

export const canManage = (role: UserRole, membership: CourseRole | null) =>
  role === 'Admin' || (membership === 'Teacher' && role !== 'Student');

export const canEditContent = (role: UserRole, membership: CourseRole | null, status: CourseStatus) =>
  canManage(role, membership) && status !== 'Archived';

export const canDelete = (role: UserRole, membership: CourseRole | null, status: CourseStatus) =>
  canManage(role, membership) && status !== 'Published';

export const canCopy = (role: UserRole, membership: CourseRole | null) => canCreateCourse(role) && canManage(role, membership);

export const canSeeSection = (canManageCourse: boolean, visible: boolean) => canManageCourse || visible;

/** Quizze (wie QuizRules im Backend): Verwaltende sehen alles, Teilnehmende nur sichtbare Quizze in sichtbaren Abschnitten. */
export const canSeeQuiz = (canManageCourse: boolean, sectionVisible: boolean, quizVisible: boolean) => canManageCourse || (sectionVisible && quizVisible);

export const isOverdue = (dueAt: string | null, now: Date = new Date()) => !!dueAt && now.getTime() > new Date(dueAt).getTime();

/** Abgeben: nicht als Kursleitung, nur einmal, nur sichtbar, im veröffentlichten Kurs und vor der Frist. */
export const canSubmitQuiz = (canManageCourse: boolean, status: CourseStatus, quizVisible: boolean, dueAt: string | null, alreadySubmitted: boolean, now: Date = new Date()) =>
  !canManageCourse && !alreadySubmitted && quizVisible && status === 'Published' && !isOverdue(dueAt, now);

/** Zusatzzeit (ms) für Übertragung und Uhrabweichung beim Zeitlimit; spiegelt QuizRules.TimeGrace. */
export const timeGraceMs = 30_000;

/** Abgabe nach Ablauf des Zeitlimits (plus Zusatzzeit)? Ohne Limit nie. */
export const isTimeUp = (timeLimitMinutes: number | null, startedAt: string, now: Date = new Date()) =>
  timeLimitMinutes !== null && now.getTime() > new Date(startedAt).getTime() + timeLimitMinutes * 60_000 + timeGraceMs;

/** Ergebnis erst nach der Frist: bis dahin weder Punkte noch Lösungen. */
export const isResultHidden = (resultAfterDue: boolean, dueAt: string | null, now: Date = new Date()) =>
  resultAfterDue && dueAt !== null && now.getTime() <= new Date(dueAt).getTime();

/** Lösungen erst, wenn keine Wiederholung mehr möglich ist. */
export const areSolutionsVisible = (canManage: boolean, hasSubmission: boolean, resultHidden: boolean, attemptsLeft: boolean) =>
  canManage || (hasSubmission && !resultHidden && !attemptsLeft);

/** Bestanden: Punkte erreichen die Grenze in Prozent; ohne Grenze null. */
export const passed = (passPercent: number | null, score: number, maxScore: number): boolean | null =>
  passPercent === null ? null : maxScore > 0 && score * 100 >= passPercent * maxScore;

/** Verbleibende Sekunden des Versuchs (ohne Zusatzzeit), mindestens 0. */
export const secondsLeft = (timeLimitMinutes: number, startedAt: string, now: Date = new Date()) =>
  Math.max(0, Math.ceil((new Date(startedAt).getTime() + timeLimitMinutes * 60_000 - now.getTime()) / 1000));

export const canSelfEnroll = (status: CourseStatus) => status === 'Published';

const transitions: Record<CourseStatus, CourseStatus[]> = {
  Draft: ['Published', 'Archived'],
  Published: ['Draft', 'Archived'],
  Archived: ['Draft'],
};

export const isAllowedTransition = (from: CourseStatus, to: CourseStatus) => transitions[from].includes(to);

// ---------- Hinweise und Fristen (NoticeRules im Backend) ----------
/** Kurs-Hinweise schreibt, wer den Kursinhalt ändern darf. */
export const canPostNoticeToCourse = (role: UserRole, membership: CourseRole | null, status: CourseStatus) => canEditContent(role, membership, status);
/** Kreis-Hinweise schreiben Lehrkräfte und Admins. */
export const canPostNoticeToCircle = (role: UserRole) => canAssignCircles(role);
/** Kreis-Hinweise sehen bestätigte Mitglieder, Lehrkräfte und Admins. */
export const canSeeCircleNotice = (role: UserRole, confirmedMember: boolean) => confirmedMember || canAssignCircles(role);
/** Aktiv bis kurz vor dem Ablaufzeitpunkt; ohne Ablaufdatum immer. */
export const isNoticeActive = (expiresAt: string | null, now: Date = new Date()) => !expiresAt || now.getTime() < new Date(expiresAt).getTime();
