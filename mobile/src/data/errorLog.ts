/**
 * Fehlerprotokoll der App (README, Abschnitt 5 „Fehlerprotokoll“), nach dem Vorbild von DMZ Finanzen:
 * technische Fehler sammeln, bereinigen und gebündelt an den Server melden. Admins sehen sie in der
 * Verwaltung. Ohne Anmeldung bleibt die Warteschlange im Speicher, bis jemand angemeldet ist.
 * Nie gemeldet: Eingaben, Tokens, Dateipfade; der Server bereinigt zusätzlich.
 */
export type ErrorSource = 'render' | 'unhandled' | 'api' | 'action';
export type ErrorEntry = {
  at: string;
  source: ErrorSource;
  name: string;
  message: string;
  stack?: string;
  componentStack?: string;
  fatal?: boolean;
  action?: string;
  status?: number;
};

/** Plattform und App-Version ergänzt die Sitzung (hält dieses Modul frei von nativen Abhängigkeiten). */
type Sender = (entries: ErrorEntry[]) => Promise<unknown>;

const MAX_QUEUE = 50;
const MAX_BATCH = 20;
let queue: ErrorEntry[] = [];
let sender: Sender | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let sending = false;
/** Gleiche Meldung nicht in Schleife melden (z. B. Fehler beim Rendern bei jedem Neuaufbau). */
const recent = new Map<string, number>();

/** Entfernt Datei-URIs, Bearer-Tokens und JWTs (wie der Server). */
export function clean(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  return value
    .replace(/\b(file|content|ph|assets-library|blob):\/\/?[^\s'"),]+/gi, '<Datei-URI>')
    .replace(/Bearer\s+[A-Za-z0-9\-_.~+/]+=*/gi, 'Bearer <entfernt>')
    .replace(/eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*/g, '<Token entfernt>');
}

const cut = (v: string | undefined, max: number) => (v && v.length > max ? v.slice(0, max - 1) + '…' : v);

/** Pfade ohne IDs, damit gleiche Fehler zusammenfallen und keine IDs im Protokoll stehen. */
export function describeAction(method: string, path: string): string {
  return `${method} ${path.split('?')[0]!.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, ':id')}`;
}

export function reportError(error: unknown, info: Omit<Partial<ErrorEntry>, 'at'> & { source: ErrorSource }): void {
  const e = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unbekannter Fehler');
  const entry: ErrorEntry = {
    at: new Date().toISOString(),
    source: info.source,
    name: cut(clean(info.name ?? e.name), 100) ?? 'Error',
    message: cut(clean(info.message ?? e.message), 500) ?? 'Unbekannter Fehler',
    stack: cut(clean(info.stack ?? e.stack), 4000),
    componentStack: cut(clean(info.componentStack), 4000),
    fatal: info.fatal,
    action: cut(info.action, 100),
    status: info.status,
  };
  const key = `${entry.source}|${entry.name}|${entry.message}|${entry.action ?? ''}`;
  const last = recent.get(key);
  if (last && Date.now() - last < 60_000) return;
  recent.set(key, Date.now());
  queue = [...queue, entry].slice(-MAX_QUEUE);
  schedule();
}

function schedule(delay = 2000) {
  if (!sender || timer || queue.length === 0) return;
  timer = setTimeout(() => {
    timer = null;
    void flush();
  }, delay);
}

export async function flush(): Promise<void> {
  if (!sender || sending || queue.length === 0) return;
  sending = true;
  const batch = queue.slice(0, MAX_BATCH);
  try {
    await sender(batch);
    queue = queue.slice(batch.length);
  } catch {
    // Melden darf nie selbst Fehler auslösen; später erneut versuchen.
  } finally {
    sending = false;
    if (queue.length > 0) schedule(30_000);
  }
}

/** Von der Sitzung gesetzt: angemeldet = Sender, abgemeldet = null. */
export function setErrorSender(next: Sender | null) {
  sender = next;
  schedule();
}

/** Nur für Tests. */
export function pendingErrors(): readonly ErrorEntry[] {
  return queue;
}
export function resetErrorLog() {
  queue = [];
  recent.clear();
  if (timer) clearTimeout(timer);
  timer = null;
}

let installed = false;
/** Unbehandelte Fehler abfangen: im Browser über window, in der App über ErrorUtils. */
export function installGlobalHandlers() {
  if (installed) return;
  installed = true;
  if (typeof document !== 'undefined' && typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
    window.addEventListener('error', (ev) => reportError(ev.error ?? ev.message, { source: 'unhandled' }));
    window.addEventListener('unhandledrejection', (ev) => reportError(ev.reason, { source: 'unhandled' }));
    return;
  }
  const utils = (globalThis as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } }).ErrorUtils;
  if (!utils) return;
  const previous = utils.getGlobalHandler();
  utils.setGlobalHandler((error, fatal) => {
    reportError(error, { source: 'unhandled', fatal });
    void flush();
    previous(error, fatal);
  });
}
