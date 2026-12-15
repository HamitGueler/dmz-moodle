import { useWindowDimensions } from 'react-native';
import { layout } from './index';

/** true ab Laptop-/Tablet-Breite; reagiert auf Fenstergröße und Drehen. */
export function useIsWide(): boolean {
  const { width } = useWindowDimensions();
  return width >= layout.wideMinWidth;
}
