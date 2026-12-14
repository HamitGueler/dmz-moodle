import { API_URL, isPreview } from './config';
import { previewFetch } from './preview/server';
import type { CourseDetail, CourseInput, CourseStatus, CourseSummary, Member, Paged, Section, SectionInput, Token, User, UserRole, CourseRole } from './types';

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
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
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

  constructor(
    base: string,
    private readonly token: () => string | null,
    private readonly onUnauthorized: () => void = () => undefined,
    private readonly fetchImpl: Fetch = isPreview ? previewFetch : (input, init) => fetch(input, init),
  ) {
    this.base = validateBaseUrl(base) + '/api/v1';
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
    if (body !== undefined) headers['Content-Type'] = 'application/json';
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
        body: body === undefined ? undefined : JSON.stringify(body),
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
      throw new ApiError(response.status, detail);
    }
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  // ---------- Anmeldung und eigenes Konto ----------
  login(username: string, password: string) {
    return this.request<Token>('POST', '/auth/login', { username, password }, { auth: false });
  }
  register(input: { username: string; displayName: string; password: string; communityCode: string }) {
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

  // ---------- Kurse ----------
  courses(params: { search?: string; status?: CourseStatus; scope?: 'mine' | 'all'; page?: number; pageSize?: number } = {}) {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') q.set(k, String(v));
    const qs = q.toString();
    return this.request<Paged<CourseSummary>>('GET', '/courses' + (qs ? '?' + qs : ''));
  }
  course(id: string) {
    return this.request<CourseDetail>('GET', `/courses/${id}`);
  }
  createCourse(input: CourseInput) {
    return this.request<CourseDetail>('POST', '/courses', input);
  }
  updateCourse(id: string, input: CourseInput, version: string) {
    return this.request<CourseDetail>('PUT', `/courses/${id}`, input, { ifMatch: version });
  }
  setCourseStatus(id: string, status: CourseStatus, version: string) {
    return this.request<CourseDetail>('POST', `/courses/${id}/status`, { status }, { ifMatch: version });
  }
  deleteCourse(id: string, version: string) {
    return this.request<void>('DELETE', `/courses/${id}`, undefined, { ifMatch: version });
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
