import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * Expo Router hängt beim Wechsel in einen anderen Bereich (z. B. von „Start“ in einen Kurs) die
 * Pfad-Parameter zusätzlich als Query an (/kurse/{id}?id={id}). Im Browser entfernen wir solche
 * Doppelungen, damit die Adresse lesbar bleibt und als Link taugt. Andere Query-Parameter bleiben.
 */
export function useCleanUrl(pathParams: Record<string, string | undefined>) {
  const key = JSON.stringify(pathParams);
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    // Der Router schreibt die Adresse erst nach dem Rendern; darum kurz danach aufräumen.
    const timer = setTimeout(() => {
      const url = new URL(window.location.href);
      let changed = false;
      for (const [name, value] of Object.entries(pathParams)) {
        if (value !== undefined && url.searchParams.get(name) === value) {
          url.searchParams.delete(name);
          changed = true;
        }
      }
      if (changed) window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
    }, 50);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}
