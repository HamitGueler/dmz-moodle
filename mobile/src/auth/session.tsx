import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { useQueryClient } from '@tanstack/react-query';
import { ApiClient, ApiError, createApi } from '../data/api';
import { setErrorSender } from '../data/errorLog';
import { deleteSecret, getSecret, setSecret } from '../data/secureStorage';
import type { Token, User } from '../data/types';

/**
 * Sitzung (README, Abschnitt 8): Token sicher auf dem Gerät (Keystore/Schlüsselbund), Nutzer
 * aus /me. Läuft das Token ab oder wird es ungültig (Passwortwechsel, Sperre), meldet die API
 * 401 und die App kehrt zur Anmeldung zurück.
 */
const TOKEN_KEY = 'dmz-moodle.token';

/** Hält das aktuelle Token außerhalb des React-Zustands, damit der API-Client es ohne Neuaufbau liest. */
class TokenStore {
  private value: string | null = null;
  get = () => this.value;
  set(token: string | null) {
    this.value = token;
  }
}

type SessionState =
  | { status: 'loading' }
  | { status: 'signedOut'; reason?: string }
  | { status: 'signedIn'; user: User }
  /** Token vorhanden, aber Server nicht erreichbar (z. B. Kaltstart): nicht abmelden, erneut versuchen lassen. */
  | { status: 'unreachable'; error: unknown };

type SessionValue = {
  state: SessionState;
  api: ApiClient;
  login: (username: string, password: string) => Promise<void>;
  register: (input: { username: string; displayName: string; password: string; communityCode: string; circleId?: string | null }) => Promise<void>;
  /** Nach Passwortwechsel: neues Token übernehmen. */
  applyToken: (token: Token) => Promise<void>;
  setUser: (user: User) => void;
  logout: () => Promise<void>;
  /** Nach „Server nicht erreichbar“: Sitzung erneut prüfen. */
  retry: () => void;
};

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [tokens] = useState(() => new TokenStore());
  const [state, setState] = useState<SessionState>({ status: 'loading' });

  const signOut = useCallback(
    async (reason?: string) => {
      tokens.set(null);
      await deleteSecret(TOKEN_KEY);
      queryClient.clear();
      setState({ status: 'signedOut', reason });
    },
    [queryClient, tokens],
  );

  const api = useMemo(
    () => createApi(tokens.get, () => void signOut('Deine Anmeldung ist abgelaufen. Bitte melde dich erneut an.')),
    [tokens, signOut],
  );

  const applyToken = useCallback(async (t: Token) => {
    tokens.set(t.token);
    await setSecret(TOKEN_KEY, t.token);
    // Neue Anmeldung: nie Daten eines vorherigen Kontos aus dem Zwischenspeicher zeigen.
    queryClient.clear();
    setState({ status: 'signedIn', user: t.user });
  }, [tokens, queryClient]);

  // Fehlerprotokoll nur mit Anmeldung senden (Server ordnet Konto und Rolle aus dem Token zu).
  useEffect(() => {
    setErrorSender(state.status === 'signedIn' ? (entries) => api.reportErrors(entries, Platform.OS, Constants.expoConfig?.version ?? 'unbekannt') : null);
  }, [state.status, api]);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    (async () => {
      const stored = await getSecret(TOKEN_KEY);
      if (!stored) {
        if (active) setState({ status: 'signedOut' });
        return;
      }
      tokens.set(stored);
      try {
        const user = await api.me();
        if (active) setState({ status: 'signedIn', user });
      } catch (error) {
        if (!active) return;
        // Nur ein abgelehntes Token führt zur Anmeldung; Netz- und Serverfehler zeigen „Erneut versuchen“.
        if (error instanceof ApiError && (error.status === 401 || error.status === 403)) await signOut();
        else setState({ status: 'unreachable', error });
      }
    })();
    return () => {
      active = false;
    };
  }, [api, signOut, tokens, attempt]);

  const value = useMemo<SessionValue>(
    () => ({
      state,
      api,
      login: async (username, password) => applyToken(await api.login(username, password)),
      register: async (input) => applyToken(await api.register(input)),
      applyToken,
      setUser: (user) => setState({ status: 'signedIn', user }),
      logout: () => signOut(),
      retry: () => {
        setState({ status: 'loading' });
        setAttempt((n) => n + 1);
      },
    }),
    [state, api, applyToken, signOut],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession außerhalb von SessionProvider');
  return ctx;
}

/** Angemeldeter Nutzer; nur in Bereichen hinter der Anmeldung verwenden. */
export function useUser(): User {
  const { state } = useSession();
  if (state.status !== 'signedIn') throw new Error('Nicht angemeldet');
  return state.user;
}

export function useApi(): ApiClient {
  return useSession().api;
}
