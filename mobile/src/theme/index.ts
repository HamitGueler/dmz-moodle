/**
 * Designsystem (README, Abschnitt 3): einzige Quelle für Farben und Bewegungswerte.
 * Abstände, Radien und Schriftgrößen kommen aus der Tailwind-Skala (gluestack-ui/NativeWind).
 */

/**
 * Farbskalen für gluestack-ui (README, Abschnitt 3). gluestack-Komponenten werden über
 * Tailwind-Klassen wie `bg-primary-500` oder `text-typography-700` eingefärbt; deren Werte
 * erzeugt `components/ui/gluestack-ui-provider/config.ts` aus diesen Skalen. 0 = hellste,
 * 950 = dunkelste Stufe, 500 = Grundton. Dunkle Variante in `darkPalette`.
 */
export const palette = {
  // DMZ-Marineblau (wie die DMZ-Webseite): Hauptaktionen, aktive Zustände, Kopfkarten.
  primary: { 0: '#F3F5F7', 50: '#E6EAEE', 100: '#CDD5DC', 200: '#A7B4BF', 300: '#7D8D9B', 400: '#506272', 500: '#2F404C', 600: '#283742', 700: '#222C33', 800: '#1B2429', 900: '#141A1E', 950: '#0C1013' },
  // Schiefergrau: zweitrangige Flächen, Icon-Kreise, neutrale Knöpfe.
  secondary: { 0: '#FBFBFB', 50: '#F5F6F6', 100: '#EEF0F0', 200: '#E7E9E9', 300: '#DADDDE', 400: '#C6CBCD', 500: '#E7E9E9', 600: '#DADDDE', 700: '#C6CBCD', 800: '#A3ABAF', 900: '#566670', 950: '#3F4C54' },
  // DMZ-Beige: Akzent (aktive Auswahl, Reservierung, Hervorhebung auf Marineblau).
  tertiary: { 0: '#FFFDF8', 50: '#FBF6EA', 100: '#F7EEDA', 200: '#EFDDB3', 300: '#E6CD95', 400: '#D9BA7A', 500: '#C9A762', 600: '#A8884A', 700: '#7F6634', 800: '#5E4B26', 900: '#433518', 950: '#2B220F' },
  error: { 0: '#FFF8F8', 50: '#FBEAE9', 100: '#F6D3D1', 200: '#E8C4C1', 300: '#E0928C', 400: '#CF5A52', 500: '#B3261E', 600: '#9A1F18', 700: '#7F1913', 800: '#64130F', 900: '#4A0E0B', 950: '#300906' },
  success: { 0: '#F6FBF8', 50: '#E3F1E8', 100: '#C8E3D2', 200: '#A1CFB2', 300: '#74B48D', 400: '#4A9168', 500: '#2E6B47', 600: '#255A3B', 700: '#1D4830', 800: '#163724', 900: '#0F2619', 950: '#08150E' },
  warning: { 0: '#FFFBF3', 50: '#FBF1DC', 100: '#F5E1B5', 200: '#ECCB85', 300: '#DFB25A', 400: '#C9933A', 500: '#A87A26', 600: '#8A6116', 700: '#6E4D12', 800: '#523A0E', 900: '#38270A', 950: '#1F1505' },
  info: { 0: '#F5F9FD', 50: '#E5EFF8', 100: '#C9DDF0', 200: '#9FC2E3', 300: '#6FA2D2', 400: '#4381BC', 500: '#1F5A8A', 600: '#1A4C75', 700: '#153D5F', 800: '#102F49', 900: '#0B2033', 950: '#06121D' },
  // Schrift: 700 = Fließtext, 900 = Überschriften, 500 = gedämpft, 400 = Platzhalter.
  typography: { 0: '#FFFFFF', 50: '#F5F6F6', 100: '#E7E9E9', 200: '#CDD1D3', 300: '#AEB4B7', 400: '#8A9094', 500: '#646B6E', 600: '#4A5357', 700: '#2F404C', 800: '#283742', 900: '#222C33', 950: '#141A1E' },
  // Rahmen und Trennlinien: warmes Beige wie die Felder der DMZ-Webseite.
  outline: { 0: '#FFFFFF', 50: '#F7F3EA', 100: '#F0EADC', 200: '#E9E0CB', 300: '#DCCFAF', 400: '#C4B48F', 500: '#A3ABAF', 600: '#7D868A', 700: '#566670', 800: '#3F4C54', 900: '#2F404C', 950: '#222C33' },
  // Flächen: 0 = Karten (weiß), 50 = Seitenhintergrund (gebrochenes Weiß der DMZ-Webseite).
  background: { 0: '#FFFFFF', 50: '#FAFBF9', 100: '#F3F4F2', 200: '#E7E9E9', 300: '#DADDDE', 400: '#C6CBCD', 500: '#A3ABAF', 600: '#7D868A', 700: '#566670', 800: '#3F4C54', 900: '#2F404C', 950: '#222C33' },
  backgroundSpecial: { error: '#FBEAE9', warning: '#FBF1DC', success: '#E3F1E8', muted: '#EEF0F0', info: '#E5EFF8' },
  indicator: { primary: '#566670', info: '#1F5A8A', error: '#B3261E' },
} as const;

type Scale = Record<0 | 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950, string>;

/** Statusskalen im Dunkelmodus: Reihenfolge umgedreht (helle Töne für Text, dunkle Tönungen als Fläche). */
function inverted(scale: Scale): Scale {
  const steps = [0, 50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const;
  const out = {} as Scale;
  steps.forEach((step, i) => (out[step] = scale[steps[steps.length - 1 - i]!]));
  return out;
}

/**
 * Dunkelmodus (README, Abschnitt 3): folgt der Systemeinstellung. Gleiche Stufen-Bedeutung wie
 * `palette`, damit dieselben Klassen in beiden Modi funktionieren: Flächen dunkles Marineblau,
 * Hauptaktionen und Kopfkarten in DMZ-Beige mit dunkler Schrift, aktive Auswahl als dunkle
 * Beige-Tönung mit beiger Schrift.
 */
export const darkPalette = {
  primary: { 0: '#1C2226', 50: '#2A2C2A', 100: '#3A3729', 200: '#5A5140', 300: '#8E7F5F', 400: '#D4C29A', 500: '#EFDDB3', 600: '#E6CD95', 700: '#F3E6C7', 800: '#F7EEDA', 900: '#FBF6EA', 950: '#FFFDF8' },
  secondary: { 0: '#161E23', 50: '#1A232A', 100: '#202A31', 200: '#26323A', 300: '#3F4C56', 400: '#33414B', 500: '#26323A', 600: '#2E3A43', 700: '#3B4852', 800: '#7D8D9B', 900: '#A9B6BF', 950: '#C9D2D8' },
  tertiary: { 0: '#1E1D19', 50: '#25231D', 100: '#2E2B22', 200: '#3D382B', 300: '#5A5140', 400: '#8E7F5F', 500: '#C9A762', 600: '#D9BA7A', 700: '#E6CD95', 800: '#EFDDB3', 900: '#F7EEDA', 950: '#FFFDF8' },
  error: inverted(palette.error),
  success: inverted(palette.success),
  warning: inverted(palette.warning),
  info: inverted(palette.info),
  typography: { 0: '#11181D', 50: '#1B252C', 100: '#26323A', 200: '#3B4852', 300: '#55636D', 400: '#7D8A93', 500: '#9AA6AE', 600: '#B5BFC6', 700: '#D5DCE0', 800: '#E4E9EC', 900: '#F1F4F6', 950: '#FFFFFF' },
  outline: { 0: '#11181D', 50: '#1E282F', 100: '#253039', 200: '#2E3A43', 300: '#3B4852', 400: '#55636D', 500: '#7D8A93', 600: '#9AA6AE', 700: '#B5BFC6', 800: '#D5DCE0', 900: '#EFDDB3', 950: '#FFFFFF' },
  background: { 0: '#1A232A', 50: '#11181D', 100: '#202A31', 200: '#26323A', 300: '#2E3A43', 400: '#3B4852', 500: '#55636D', 600: '#7D8A93', 700: '#9AA6AE', 800: '#D5DCE0', 900: '#EFDDB3', 950: '#FFFFFF' },
  backgroundSpecial: { error: '#3A2022', warning: '#3A3020', success: '#1E3326', muted: '#1F2A31', info: '#1C2C3B' },
  indicator: { primary: '#A9B6BF', info: '#6FA2D2', error: '#E0928C' },
} as const;

export type ColorMode = 'light' | 'dark';

/**
 * Markenflächen (Kopfkarten, Anmeldeseite): bleiben in beiden Modi Marineblau mit heller Schrift.
 * Nicht über `bg-primary-500`, weil Primär im Dunkelmodus Beige ist.
 */
export const brand = {
  surface: palette.primary[500],
  onSurface: palette.typography[0],
  accent: palette.tertiary[200],
  muted: palette.primary[100],
  subtle: palette.primary[200],
  accentWash: 'rgba(239,221,179,0.16)',
  /** Abdunklung über Bannerbildern (weiße Schrift bleibt lesbar). */
  scrim: 'rgba(20,28,34,0.55)',
  onSurfaceMuted: palette.typography[100],
  /** Hintergrund der Datei-Vorschau (Bilder und PDF-Seiten kommen auf Dunkel am besten zur Geltung). */
  viewer: 'rgba(20,28,34,0.94)',
} as const;

/**
 * Einzelwerte für Stellen, die keine Tailwind-Klasse annehmen (SVG-Diagramme, Spinner).
 * Abgeleitet aus `palette`; Markenfarben wie die DMZ-Webseite: Marineblau #2F404C, Schiefer #566670, Grund #FAFBF9, Beige #EFDDB3.
 */
export const colors = themeColors('light');

/** Einzelwerte je Modus; in Komponenten über `useThemeColors()` aus `theme/useThemeColors`. */
export function themeColors(mode: ColorMode) {
  const p = mode === 'dark' ? darkPalette : palette;
  return {
    navy: palette.primary[500],
    primary: p.primary[500],
    slate: p.secondary[900],
    page: p.background[50],
    beige: palette.tertiary[200],
    text: p.typography[900],
    textMuted: p.typography[500],
    border: p.outline[200],
    switchOff: p.outline[300],
    switchOn: p.primary[400],
    thumb: mode === 'dark' ? p.typography[900] : p.background[0],
  };
}

/**
 * Bewegung (README, Abschnitt 3): kurze, federnde Rückmeldungen statt harter Sprünge.
 * Alle Animationen laufen über Animated (RN-Core), keine native Zusatzbibliothek.
 */
export const motion = {
  pressScale: { card: 0.98, button: 0.96, chip: 0.95 },
  pressIn: { speed: 50, bounciness: 0 },
  pressOut: { speed: 20, bounciness: 6 },
  duration: { fast: 150, normal: 220, slow: 320 },
  /** Versatz pro Listeneintrag beim Einblenden; nach maxStaggerItems keine weitere Verzögerung. */
  stagger: 40,
  maxStaggerItems: 8,
  enterOffset: 12,
} as const;

/**
 * Responsives Layout (README, Abschnitt 3): ab `wideMinWidth` (Laptop, Desktop-Browser,
 * Tablet quer) Seitenleiste statt Tab-Leiste und Inhalt mit Maximalbreite, zentriert.
 * Darunter (Handy) bleibt alles wie gehabt. Werte in dp bzw. CSS-Pixeln.
 */
export const layout = {
  wideMinWidth: 900,
  /** Übersichten, Listen, Berichte. */
  contentMaxWidth: 1200,
  /** Formulare, Detailansicht, Profil: lesbare Zeilenlänge. */
  narrowMaxWidth: 720,
  /** Anmeldung. */
  loginMaxWidth: 460,
  sideNavWidth: 264,
  /** Seitenrand Handy / breit. */
  gutter: 24,
  gutterWide: 40,
} as const;
