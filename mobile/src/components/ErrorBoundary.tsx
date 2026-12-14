import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { reportError } from '../data/errorLog';
import { brand, palette } from '../theme';

/**
 * Letzte Absicherung (README, Abschnitt 3): statt eines weißen Bildschirms eine verständliche
 * Meldung mit „Neu laden“. Bewusst nur RN-Core, falls das Designsystem selbst der Auslöser ist.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown, info: React.ErrorInfo) {
    console.error('Unerwarteter Fehler in der Oberfläche', error);
    reportError(error, { source: 'render', componentStack: info.componentStack ?? undefined, fatal: true });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: palette.background[50] }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: palette.typography[900], marginBottom: 8 }}>Etwas ist schiefgelaufen</Text>
        <Text style={{ color: palette.typography[600], textAlign: 'center', marginBottom: 24 }}>Die Ansicht konnte nicht angezeigt werden. Bitte lade sie neu.</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => this.setState({ failed: false })}
          style={{ backgroundColor: palette.primary[500], paddingHorizontal: 24, minHeight: 48, justifyContent: 'center', borderRadius: 12 }}
        >
          <Text style={{ color: brand.onSurface, fontWeight: '600' }}>Neu laden</Text>
        </Pressable>
      </View>
    );
  }
}
