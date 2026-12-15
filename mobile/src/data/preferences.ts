import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Kleine Anzeige-Einstellungen, auf dem Gerät gespeichert (README, Abschnitt 3 „Kursübersicht“):
 * Kacheln oder Liste. Ein gemeinsamer Speicher, damit alle Ansichten dieselbe Wahl zeigen.
 */
export type CourseLayout = 'kacheln' | 'liste';
const KEY = 'dmz-moodle.kursansicht';

let current: CourseLayout = 'kacheln';
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function load() {
  if (loaded) return;
  loaded = true;
  AsyncStorage.getItem(KEY)
    .then((v) => {
      if ((v === 'kacheln' || v === 'liste') && v !== current) {
        current = v;
        emit();
      }
    })
    .catch(() => undefined);
}

function subscribe(listener: () => void) {
  load();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useCourseLayout(): [CourseLayout, (v: CourseLayout) => void] {
  const value = useSyncExternalStore(subscribe, () => current, () => current);
  return [
    value,
    (v) => {
      current = v;
      emit();
      AsyncStorage.setItem(KEY, v).catch(() => undefined);
    },
  ];
}
