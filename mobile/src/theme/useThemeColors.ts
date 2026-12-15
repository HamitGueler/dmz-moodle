import { useColorScheme } from 'nativewind';
import { ColorMode, themeColors } from './index';

/** Aktueller Farbmodus (System, Hell oder Dunkel; README Abschnitt 3). */
export function useColorMode(): ColorMode {
  const { colorScheme } = useColorScheme();
  return colorScheme === 'dark' ? 'dark' : 'light';
}

/** Einzelfarben für Stellen ohne Tailwind-Klasse (SVG, Spinner, Switch) im aktuellen Modus. */
export function useThemeColors() {
  const mode = useColorMode();
  return { ...themeColors(mode), mode };
}
