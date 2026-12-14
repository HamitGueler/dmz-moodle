import React, { useMemo } from 'react';
import { View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { logoSvg } from '../brand/logo';

/**
 * DMZ-Moodle-Logo (README, Abschnitt 3 „Logo“): dieselbe Zeichnung wie App-Icon und Favicon
 * aus src/brand/logo.ts, hier als Vektor für Seitenleiste, Anmeldung und Kopfbereiche.
 */
export function AppLogo({ size = 40, rounded = true }: { size?: number; rounded?: boolean }) {
  const xml = useMemo(() => logoSvg({ background: true, rounded }), [rounded]);
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="DMZ Moodle" style={{ width: size, height: size }}>
      <SvgXml xml={xml} width={size} height={size} />
    </View>
  );
}
