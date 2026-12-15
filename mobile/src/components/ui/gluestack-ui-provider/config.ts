import { vars } from 'nativewind';
import { darkPalette, palette } from '../../../theme';

/**
 * Farbvariablen für gluestack-ui, erzeugt aus den Skalen in src/theme (`palette`), damit
 * das Designsystem die einzige Quelle für Farben bleibt (README, Abschnitt 3).
 */
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};

const scales = ['primary', 'secondary', 'tertiary', 'error', 'success', 'warning', 'info', 'typography', 'outline', 'background'] as const;

function toVars(pal: typeof palette | typeof darkPalette): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of scales) {
    for (const [step, hex] of Object.entries(pal[name])) out[`--color-${name}-${step}`] = rgb(hex);
  }
  for (const [k, hex] of Object.entries(pal.backgroundSpecial)) out[`--color-background-${k}`] = rgb(hex);
  for (const [k, hex] of Object.entries(pal.indicator)) out[`--color-indicator-${k}`] = rgb(hex);
  return out;
}

// Hell und dunkel aus src/theme; der Provider wählt nach Systemeinstellung (README, Abschnitt 3).
export const config = { light: vars(toVars(palette)), dark: vars(toVars(darkPalette)) };
