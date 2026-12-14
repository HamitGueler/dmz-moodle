import { clean, describeAction, flush, pendingErrors, reportError, resetErrorLog, setErrorSender } from '../errorLog';

describe('Fehlerprotokoll der App', () => {
  beforeEach(() => {
    resetErrorLog();
    setErrorSender(null);
  });

  it('entfernt Tokens und Dateipfade', () => {
    expect(clean('Bearer abc.def und file:///data/user/0/beleg.pdf')).toBe('Bearer <entfernt> und <Datei-URI>');
    expect(clean('jwt eyJhbGciOiJIUzI1.eyJzdWIiOiIx.sig')).toBe('jwt <Token entfernt>');
    expect(describeAction('GET', '/courses/0f8fad5b-d9cb-469f-a165-70867728950e/quizzes/7c9e6679-7425-40de-944b-e07fc1f90ae7?x=1')).toBe('GET /courses/:id/quizzes/:id');
  });

  it('meldet gleiche Fehler nur einmal pro Minute und sendet gebündelt, sobald angemeldet', async () => {
    reportError(new TypeError('kaputt'), { source: 'action' });
    reportError(new TypeError('kaputt'), { source: 'action' });
    reportError(new Error('anders'), { source: 'render', componentStack: 'in Kurs' });
    expect(pendingErrors()).toHaveLength(2);

    const sent: unknown[][] = [];
    setErrorSender(async (entries) => {
      sent.push(entries);
    });
    await flush();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toHaveLength(2);
    expect(pendingErrors()).toHaveLength(0);
  });

  it('behält Einträge, wenn das Senden scheitert', async () => {
    reportError(new Error('offline'), { source: 'api', status: 503 });
    setErrorSender(async () => {
      throw new Error('kein Netz');
    });
    await flush();
    expect(pendingErrors()).toHaveLength(1);
  });
});
