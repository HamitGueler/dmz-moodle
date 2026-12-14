import { ApiClient, ApiError, defaultMessage, errorMessage, validateBaseUrl } from '../api';

type Call = { url: string; init: RequestInit };

function client(responses: (Response | Error)[], token: string | null = 't0k3n', onUnauthorized = jest.fn()) {
  const calls: Call[] = [];
  const fetchImpl = jest.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error('keine Antwort vorbereitet');
    if (next instanceof Error) throw next;
    return next;
  });
  return { api: new ApiClient('https://api.example.org/', () => token, onUnauthorized, fetchImpl), calls, onUnauthorized };
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('API-Client', () => {
  beforeEach(() => jest.useRealTimers());

  it('setzt Token, Pfad und Abfrageparameter', async () => {
    const { api, calls } = client([json(200, { items: [], total: 0, page: 1, pageSize: 100 })]);
    await api.courses({ search: 'tajwid', status: 'Published', pageSize: 100 });
    expect(calls[0]!.url).toBe('https://api.example.org/api/v1/courses?search=tajwid&status=Published&pageSize=100');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBe('Bearer t0k3n');
  });

  it('schickt If-Match bei Änderungen (optimistische Sperre)', async () => {
    const { api, calls } = client([json(200, { id: 'c1' })]);
    await api.updateCourse('c1', { title: 'Neu', description: '' }, '"v1"');
    expect(calls[0]!.init.method).toBe('PUT');
    expect((calls[0]!.init.headers as Record<string, string>)['If-Match']).toBe('"v1"');
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ title: 'Neu', description: '' });
  });

  it('übernimmt den deutschen Fehlertext des Servers', async () => {
    const { api } = client([json(400, { detail: 'Der Kurstitel braucht mindestens 3 Zeichen.' })]);
    await expect(api.createCourse({ title: 'A', description: '' })).rejects.toMatchObject({ status: 400, message: 'Der Kurstitel braucht mindestens 3 Zeichen.' });
  });

  it('409 ohne Text bekommt eine verständliche Meldung', async () => {
    const { api } = client([new Response('', { status: 409 })]);
    const error = await api.setCourseStatus('c1', 'Published', '"alt"').catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(errorMessage(error)).toMatch(/inzwischen geändert/);
  });

  it('401 meldet die Sitzung ab', async () => {
    const { api, onUnauthorized } = client([new Response('', { status: 401 })]);
    await expect(api.me()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalled();
  });

  it('ohne Token wird gar nicht erst angefragt', async () => {
    const { api, calls } = client([], null);
    await expect(api.me()).rejects.toMatchObject({ status: 401 });
    expect(calls).toHaveLength(0);
  });

  it('lesende Anfragen werden bei Kaltstart (503) einmal wiederholt', async () => {
    const { api, calls } = client([new Response('', { status: 503 }), json(200, { id: 'c1' })]);
    await expect(api.course('c1')).resolves.toEqual({ id: 'c1' });
    expect(calls).toHaveLength(2);
  });

  it('schreibende Anfragen werden nie automatisch wiederholt', async () => {
    const { api, calls } = client([new TypeError('Network request failed')]);
    await expect(api.enroll('K7QM4XPA')).rejects.toMatchObject({ status: 0 });
    expect(calls).toHaveLength(1);
  });

  it('Anmeldung schickt kein Token', async () => {
    const { api, calls } = client([json(200, { token: 'x', expiresAt: '', user: {} })], null);
    await api.login('lehrer', 'geheim-geheim');
    expect((calls[0]!.init.headers as Record<string, string>).Authorization).toBeUndefined();
  });

  it('204 liefert undefined', async () => {
    const { api } = client([new Response(null, { status: 204 })]);
    await expect(api.deleteSection('c1', 's1')).resolves.toBeUndefined();
  });

  it('Standardtexte', () => {
    expect(defaultMessage(0)).toMatch(/nicht erreichbar/);
    expect(defaultMessage(403)).toMatch(/Berechtigung/);
    expect(defaultMessage(429)).toMatch(/Minute/);
    expect(defaultMessage(500)).toMatch(/Server/);
    expect(errorMessage(new Error('x'))).toMatch(/Unerwartet/);
  });
});

describe('Server-Adresse', () => {
  it('verlangt HTTPS außer im lokalen Netz', () => {
    expect(validateBaseUrl('https://api.dmz.de/')).toBe('https://api.dmz.de');
    expect(validateBaseUrl('http://localhost:5080')).toBe('http://localhost:5080');
    expect(validateBaseUrl('http://192.168.1.20:5080')).toBe('http://192.168.1.20:5080');
    expect(() => validateBaseUrl('http://api.dmz.de')).toThrow(/HTTPS/);
    expect(() => validateBaseUrl('https://user:pw@api.dmz.de')).toThrow(/Zugangsdaten/);
  });
});
