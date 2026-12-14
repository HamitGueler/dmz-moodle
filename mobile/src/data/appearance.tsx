import React, { createContext, useContext, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

/** Erscheinungsbild (README, Abschnitt 3 „Dunkelmodus“): System, Hell oder Dunkel; auf dem Gerät gespeichert. */
export type Appearance = 'system' | 'light' | 'dark';
const KEY = 'dmz-moodle.appearance';

const AppearanceContext = createContext<{ appearance: Appearance; setAppearance: (a: Appearance) => void }>({
  appearance: 'system',
  setAppearance: () => undefined,
});

export function AppearanceProvider({ children }: { children: (appearance: Appearance) => React.ReactNode }) {
  const [appearance, setState] = useState<Appearance>('system');
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === 'light' || v === 'dark' || v === 'system') setState(v);
      })
      .catch(() => undefined);
  }, []);
  const setAppearance = (a: Appearance) => {
    setState(a);
    AsyncStorage.setItem(KEY, a).catch(() => undefined);
  };
  return <AppearanceContext.Provider value={{ appearance, setAppearance }}>{children(appearance)}</AppearanceContext.Provider>;
}

export const useAppearance = () => useContext(AppearanceContext);
