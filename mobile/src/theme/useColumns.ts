import { useWindowDimensions } from 'react-native';
import { layout } from './index';

/** Spalten für Kartenraster: 1 am Handy, 2 ab Tablet, 3 am breiten Desktop. */
export function useColumns(): number {
  const { width } = useWindowDimensions();
  const content = width >= layout.wideMinWidth ? Math.min(width - layout.sideNavWidth, layout.contentMaxWidth) : width;
  if (content >= 980) return 3;
  if (content >= 620) return 2;
  return 1;
}
