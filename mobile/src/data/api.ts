import { API_URL, isPreview } from './config';
import { previewFetch } from './preview/server';
import { describeAction, reportError } from './errorLog';
import type {
  AnswerInput,
  Circle,
  ClientErrorEntry,
  CircleMember,
  CircleOverview,
  CopyCourseInput,
  CourseDetail,
  CourseInput,
  CourseRole,
  CourseStatus,
  CourseSummary,
  FileLink,
  Material,
  MaterialInput,
  Member,
  Paged,
  QuizDetail,
  QuizImage,
  QuizInput,
  Section,
  SectionInput,
  Submission,
  Token,
  UploadFile,
  User,
  UserRole,
  UserSuggestion,
  Agenda,
  Notice,
  NoticeInput,
} from './types';

/**
 * Typisierter Client für das .NET-Backend (README, Abschnitt 6). Der Server ist die Quelle der
 * Wahrheit: Berechtigungen und Konflikte (409) entscheidet nur das Backend.
 *
 * Kaltstart: Azure Container Apps und Azure SQL Free Tier schlafen bei Leerlauf. Daher ein
 * großzügiges Zeitlimit und für lesende Anfragen eine automatische Wiederholung bei
 * Netzwerkfehlern und 502/503/504. Schreibende Anfragen werden nie automatisch wiederholt.
 */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    /** Deutscher Fehlertext des Servers (ProblemDetails.detail), falls vorhanden. */
    public readonly detail?: string,
  ) {
    super(detail ?? defaultMessage(status));
    this.name = 'ApiError';
  }
}

export function defaultMessage(status: number): string {
  if (status === 0) return 'Server nicht erreichbar. Bitte Verbindung prüfen und erneut versuchen.';
  if (status === 401) return 'Deine Anmeldung ist abgelaufen. Bitte erneut anmelden.';
  if (status === 403) return 'Dafür fehlt dir die Berechtigung.';
  if (status === 404) return 'Nicht gefunden. Der Eintrag wurde möglicherweise gelöscht.';
  if (status === 409) return 'Der Eintrag wurde inzwischen geändert. Die Ansicht wurde aktualisiert.';
  if (status === 429) return 'Zu viele Versuche. Bitte eine Minute warten.';
  if (status >= 500) return 'Fehler auf dem Server. Bitte später erneut versuchen.';
  return `Anfrage fehlgeschlagen (${status}).`;
}

/** Lesbarer Fehlertext für die Oberfläche. */
/** Fehler mit einer Meldung, die so angezeigt werden darf (z. B. „Die PDF-Datei ist beschädigt“). */
export class UserFacingError extends Error {}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError || error instanceof UserFacingError) return error.message;
  return 'Unerwarteter Fehler. Bitte erneut versuchen.';
}

const TIMEOUT_MS = 30_000;
const RETRY_DELAY_MS = 1_500;

/** HTTPS ist Pflicht; HTTP nur für lokale Entwicklungsrechner (localhost, Emulator, Heimnetz). */
export function validateBaseUrl(base: string): string {
  const url = new URL(base);
  const host = url.hostname;
  const local = host === 'localhost' || host === '127.0.0.1' || host === '10.0.2.2' || /^192\.168\.|^10\.|^172\.(1[6-9]|2\d|3[01])\./.test(host);
  if (url.username || url.password || url.search || url.hash) throw new Error('API-Adresse darf keine Zugangsdaten oder Parameter enthalten');
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new Error('API-Adresse muss HTTPS verwenden');
  return base.replace(/\/+$/, '');
}

type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

type RequestOptions = { auth?: boolean; retry?: boolean; ifMatch?: string };

export class ApiClient {
  private readonly base: string;
  private readonly root: string;

  constructor(
    base: string,
    private readonly token: () => string | null,
    private readonly onUnauthorized: () => void = () => undefined,
    private readonly fetchImpl: Fetch = isPreview ? previewFetch : (input, init) => fetch(input, init),
  ) {
    this.root = validateBaseUrl(base);
    this.base = this.root + '/api/v1';
  }

  async request<T>(method: string, path: string, body?: unknown, opts: RequestOptions = {}): Promise<T> {
    const retry = opts.retry ?? method === 'GET';
    try {
      return await this.once<T>(method, path, body, opts);
    } catch (e) {
      if (retry && e instanceof ApiError && [0, 502, 503, 504].includes(e.status)) {
        await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
        return this.once<T>(method, path, body, opts);
      }
      throw e;
    }
  }

  private async once<T>(method: string, path: string, body: unknown, opts: RequestOptions): Promise<T> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    const isForm = typeof FormData !== 'undefined' && body instanceof FormData;
    // Bei Formularen (Datei-Upload) setzt fetch den Content-Type samt Trennzeichen selbst.
    if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
    if (opts.ifMatch) headers['If-Match'] = opts.ifMatch;
    const auth = opts.auth ?? true;
    if (auth) {
      const t = this.token();
      if (!t) throw new ApiError(401);
      headers.Authorization = 'Bearer ' + t;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let response: Response;
    try {
      response = await this.fetchImpl(this.base + path, {
        method,
        headers,
        body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
        signal: controller.signal,
      });
    } catch {
      throw new ApiError(0);
    } finally {
      clearTimeout(timer);
    }
    if (!response.ok) {
      let detail: string | undefined;
      try {
        const problem = (await response.json()) as { detail?: unknown };
        if (typeof problem.detail === 'string' && problem.detail) detail = problem.detail;
      } catch {
        // Kein JSON: Standardtext verwenden.
      }
      if (response.status === 401 && auth) this.onUnauthorized();
      const error = new ApiError(response.status, detail);
      // Serverfehler ins Fehlerprotokoll (nicht das Melden selbst, sonst Schleife).
      if (response.status >= 500 && !path.startsWith('/client-errors')) reportError(error, { source: 'api', name: 'ApiError', action: describeAction(method, path), status: response.status });
      throw error;
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  // ---------- Anmeldung und eigenes Konto ----------
  login(username: string, password: string) {
    return this.request<Token>('POST', '/auth/login', { username, password }, { auth: false });
  }
  register(input: { username: string; displayName: string; password: string; communityCode: string; circleId?: string | null }) {
    return this.request<Token>('POST', '/auth/register', input, { auth: false });
  }
  usernameAvailable(username: string) {
    return this.request<{ available: boolean; reason?: string | null }>('GET', '/auth/username-available?username=' + encodeURIComponent(username), undefined, { auth: false, retry: false });
  }
  me() {
    return this.request<User>('GET', '/me');
  }
  updateProfile(displayName: string) {
    return this.request<User>('PUT', '/me', { displayName });
  }
  changePassword(currentPassword: string, newPassword: string) {
    return this.request<Token>('PUT', '/me/password', { currentPassword, newPassword });
  }

  // ---------- Kreise ----------
  /** Öffentlich: Namen für Registrierung und Kursformular. */
  circles() {
    return this.request<Circle[]>('GET', '/circles', undefined, { auth: false });
  }
  circleOverview() {
    return this.request<CircleOverview[]>('GET', '/circles/overview');
  }
  createCircle(input: { name: string; description?: string }) {
    return this.request<Circle>('POST', '/circles', input);
  }
  updateCircle(id: string, input: { name: string; description?: string }) {
    return this.request<Circle>('PUT', `/circles/${id}`, input);
  }
  deleteCircle(id: string) {
    return this.request<void>('DELETE', `/circles/${id}`);
  }
  circleMembers(id: string) {
    return this.request<CircleMember[]>('GET', `/circles/${id}/members`);
  }
  assignCircle(id: string, username: string) {
    return this.request<CircleMember>('POST', `/circles/${id}/members`, { username });
  }
  confirmCircleMember(id: string, userId: string) {
    return this.request<CircleMember>('POST', `/circles/${id}/members/${userId}/confirm`);
  }
  removeCircleMember(id: string, userId: string) {
    return this.request<void>('DELETE', `/circles/${id}/members/${userId}`);
  }

  // ---------- Kurse ----------
  courses(params: { search?: string; status?: CourseStatus; scope?: 'mine' | 'all'; page?: number; pageSize?: number } = {}) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
    const qs = q.toString();
    return this.request<Paged<CourseSummary>>('GET', '/courses' + (qs ? '?' + qs : '')).then((p) => ({ ...p, items: p.items.map((c) => this.withRoot(c)) }));
  }
  course(id: string) {
    return this.request<CourseDetail>('GET', `/courses/${id}`).then((c) => this.withRoot(c));
  }
  createCourse(input: CourseInput) {
    return this.request<CourseDetail>('POST', '/courses', input).then((c) => this.withRoot(c));
  }
  updateCourse(id: string, input: CourseInput, version: string) {
    return this.request<CourseDetail>('PUT', `/courses/${id}`, input, { ifMatch: version }).then((c) => this.withRoot(c));
  }
  setCourseStatus(id: string, status: CourseStatus, version: string) {
    return this.request<CourseDetail>('POST', `/courses/${id}/status`, { status }, { ifMatch: version }).then((c) => this.withRoot(c));
  }
  deleteCourse(id: string, version: string) {
    return this.request<void>('DELETE', `/courses/${id}`, undefined, { ifMatch: version });
  }
  copyCourse(id: string, input: CopyCourseInput) {
    return this.request<CourseDetail>('POST', `/courses/${id}/copy`, input).then((c) => this.withRoot(c));
  }
  newEnrollmentKey(id: string) {
    return this.request<{ enrollmentKey: string }>('POST', `/courses/${id}/enrollment-key`);
  }
  disableEnrollmentKey(id: string) {
    return this.request<{ enrollmentKey: null }>('DELETE', `/courses/${id}/enrollment-key`);
  }
  enroll(key: string) {
    return this.request<{ courseId: string; title: string }>('POST', '/enrollments', { key });
  }
  members(id: string) {
    return this.request<Member[]>('GET', `/courses/${id}/members`);
  }
  addMember(id: string, username: string, role: CourseRole) {
    return this.request<Member>('POST', `/courses/${id}/members`, { username, role });
  }
  removeMember(id: string, userId: string) {
    return this.request<void>('DELETE', `/courses/${id}/members/${userId}`);
  }
  addSection(id: string, input: SectionInput) {
    return this.request<Section>('POST', `/courses/${id}/sections`, input);
  }
  updateSection(id: string, sectionId: string, input: SectionInput, version: string) {
    return this.request<Section>('PUT', `/courses/${id}/sections/${sectionId}`, input, { ifMatch: version });
  }
  deleteSection(id: string, sectionId: string) {
    return this.request<void>('DELETE', `/courses/${id}/sections/${sectionId}`);
  }
  reorderSections(id: string, sectionIds: string[]) {
    return this.request<Section[]>('PUT', `/courses/${id}/sections/order`, { sectionIds });
  }

  // ---------- Material ----------
  addMaterial(id: string, sectionId: string, input: MaterialInput) {
    return this.request<Material>('POST', `/courses/${id}/sections/${sectionId}/materials`, input);
  }
  updateMaterial(id: string, sectionId: string, materialId: string, input: MaterialInput, version: string) {
    return this.request<Material>('PUT', `/courses/${id}/sections/${sectionId}/materials/${materialId}`, input, { ifMatch: version });
  }
  deleteMaterial(id: string, sectionId: string, materialId: string) {
    return this.request<void>('DELETE', `/courses/${id}/sections/${sectionId}/materials/${materialId}`);
  }
  reorderMaterials(id: string, sectionId: string, materialIds: string[]) {
    return this.request<Material[]>('PUT', `/courses/${id}/sections/${sectionId}/materials/order`, { materialIds });
  }
  uploadMaterial(id: string, sectionId: string, file: UploadFile, title?: string) {
    const form = new FormData();
    if (file.file) form.append('file', file.file, file.name);
    // React Native: Datei als { uri, name, type } (wird beim Senden gestreamt).
    else form.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream', size: file.size } as unknown as Blob);
    if (title) form.append('title', title);
    return this.request<Material>('POST', `/courses/${id}/sections/${sectionId}/materials/files`, form);
  }
  /** Kurzlebige, signierte Adresse zum Öffnen einer Datei (Browser, Mediaplayer). */
  async fileLink(id: string, sectionId: string, materialId: string): Promise<FileLink> {
    const link = await this.request<FileLink>('GET', `/courses/${id}/sections/${sectionId}/materials/${materialId}/link`);
    return { ...link, url: link.url.startsWith('/') ? this.root + link.url : link.url };
  }

  // ---------- Kursbanner ----------
  private withRoot<T extends { banner: { imageUrl: string | null } }>(c: T): T {
    const url = c.banner?.imageUrl;
    return url && url.startsWith('/') ? { ...c, banner: { ...c.banner, imageUrl: this.root + url } } : c;
  }
  async setBannerColor(id: string, color: string | null, version: string) {
    return this.withRoot(await this.request<CourseDetail>('PUT', `/courses/${id}/banner`, { color }, { ifMatch: version }));
  }
  async uploadBanner(id: string, file: UploadFile, version: string) {
    const form = new FormData();
    if (file.file) form.append('file', file.file, file.name);
    else form.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? 'image/jpeg', size: file.size } as unknown as Blob);
    return this.withRoot(await this.request<CourseDetail>('POST', `/courses/${id}/banner/image`, form, { ifMatch: version }));
  }
  async removeBanner(id: string, version: string) {
    return this.withRoot(await this.request<CourseDetail>('DELETE', `/courses/${id}/banner/image`, undefined, { ifMatch: version }));
  }

  // ---------- Quizze ----------
  async createQuiz(id: string, sectionId: string, input: QuizInput) {
    return this.withQuizRoot(await this.request<QuizDetail>('POST', `/courses/${id}/sections/${sectionId}/quizzes`, input));
  }
  agenda() {
    return this.request<Agenda>('GET', '/agenda');
  }
  notices(target: { courseId: string } | { circleId: string }) {
    return this.request<Notice[]>('GET', 'courseId' in target ? `/courses/${target.courseId}/notices` : `/circles/${target.circleId}/notices`);
  }
  createNotice(target: { courseId: string } | { circleId: string }, input: NoticeInput) {
    return this.request<Notice>('POST', 'courseId' in target ? `/courses/${target.courseId}/notices` : `/circles/${target.circleId}/notices`, input);
  }
  updateNotice(id: string, input: NoticeInput, version: string) {
    return this.request<Notice>('PUT', `/notices/${id}`, input, { ifMatch: version });
  }
  deleteNotice(id: string) {
    return this.request<void>('DELETE', `/notices/${id}`);
  }
  /** Signierte Adressen der API (/api/v1/…) bekommen den Server davor. */
  private abs(url: string | null): string | null {
    return url && url.startsWith('/') ? this.root + url : url;
  }
  private withQuizRoot<T extends QuizDetail>(q: T): T {
    const submission = (s: Submission): Submission => ({ ...s, answers: s.answers.map((a) => ({ ...a, fileUrl: this.abs(a.fileUrl) })) });
    return { ...q, questions: q.questions.map((x) => ({ ...x, imageUrl: this.abs(x.imageUrl) })), mySubmission: q.mySubmission ? submission(q.mySubmission) : null };
  }
  async quiz(id: string, quizId: string) {
    return this.withQuizRoot(await this.request<QuizDetail>('GET', `/courses/${id}/quizzes/${quizId}`));
  }
  async uploadQuizImage(id: string, file: UploadFile): Promise<QuizImage> {
    const form = new FormData();
    if (file.file) form.append('file', file.file, file.name);
    else form.append('file', { uri: file.uri, name: file.name, type: file.mimeType ?? 'image/jpeg', size: file.size } as unknown as Blob);
    const image = await this.request<QuizImage>('POST', `/courses/${id}/quiz-images`, form);
    return { ...image, url: this.abs(image.url)! };
  }
  async updateQuiz(id: string, quizId: string, input: QuizInput, version: string) {
    return this.withQuizRoot(await this.request<QuizDetail>('PUT', `/courses/${id}/quizzes/${quizId}`, input, { ifMatch: version }));
  }
  deleteQuiz(id: string, quizId: string) {
    return this.request<void>('DELETE', `/courses/${id}/quizzes/${quizId}`);
  }
  /** Beginnt einen Versuch; der Server misst das Zeitlimit. */
  async startQuiz(id: string, quizId: string) {
    return this.withQuizRoot(await this.request<QuizDetail>('POST', `/courses/${id}/quizzes/${quizId}/start`, undefined, { retry: false }));
  }
  /** Mit Dateien (Datei-Abgabe, Audio) als multipart: Feld „answers“ und je Frage „file_<ID ohne Bindestriche>“. */
  async submitQuiz(id: string, quizId: string, answers: AnswerInput[], files: Record<string, UploadFile> = {}) {
    const url = `/courses/${id}/quizzes/${quizId}/submissions`;
    const entries = Object.entries(files);
    if (entries.length === 0) return this.withQuizRoot(await this.request<QuizDetail>('POST', url, { answers }, { retry: false }));
    const form = new FormData();
    form.append('answers', JSON.stringify(answers));
    for (const [questionId, file] of entries) {
      const field = 'file_' + questionId.replaceAll('-', '');
      if (file.file) form.append(field, file.file, file.name);
      else form.append(field, { uri: file.uri, name: file.name, type: file.mimeType ?? 'application/octet-stream', size: file.size } as unknown as Blob);
    }
    return this.withQuizRoot(await this.request<QuizDetail>('POST', url, form, { retry: false }));
  }
  private withSubmissionRoot(s: Submission): Submission {
    return { ...s, answers: s.answers.map((a) => ({ ...a, fileUrl: this.abs(a.fileUrl) })) };
  }
  async submissions(id: string, quizId: string) {
    return (await this.request<Submission[]>('GET', `/courses/${id}/quizzes/${quizId}/submissions`)).map((s) => this.withSubmissionRoot(s));
  }
  async grade(id: string, quizId: string, submissionId: string, grades: { questionId: string; points: number }[]) {
    return this.withSubmissionRoot(await this.request<Submission>('PUT', `/courses/${id}/quizzes/${quizId}/submissions/${submissionId}/grades`, { grades }));
  }

  // ---------- Teilnehmer-Vorschläge und Fehlerprotokoll ----------
  searchUsers(q: string) {
    return this.request<UserSuggestion[]>('GET', '/users/search?q=' + encodeURIComponent(q));
  }
  reportErrors(entries: unknown[], platform: string, appVersion: string) {
    return this.request<void>('POST', '/client-errors', { entries, platform, appVersion }, { retry: false });
  }
  clientErrors(limit = 200) {
    return this.request<ClientErrorEntry[]>('GET', '/client-errors?limit=' + limit);
  }
  clearClientErrors() {
    return this.request<void>('DELETE', '/client-errors');
  }

  // ---------- Verwaltung ----------
  users(params: { search?: string; role?: UserRole; page?: number; pageSize?: number } = {}) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
    return this.request<Paged<User>>('GET', '/admin/users?' + q.toString());
  }
  createUser(input: { username: string; displayName: string; role: UserRole }) {
    return this.request<{ user: User; temporaryPassword: string }>('POST', '/admin/users', input);
  }
  updateUser(id: string, input: { role?: UserRole; disabled?: boolean; displayName?: string }) {
    return this.request<User>('PATCH', `/admin/users/${id}`, input);
  }
  resetPassword(id: string) {
    return this.request<{ user: User; temporaryPassword: string }>('POST', `/admin/users/${id}/reset-password`);
  }
  communityCode() {
    return this.request<{ code: string | null }>('GET', '/admin/community-code');
  }
  setCommunityCode(code: string | null) {
    return this.request<{ code: string }>('PUT', '/admin/community-code', { code });
  }
}

export function createApi(token: () => string | null, onUnauthorized: () => void) {
  return new ApiClient(API_URL, token, onUnauthorized);
}
