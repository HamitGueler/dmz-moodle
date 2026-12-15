import '../../global.css';
import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { MutationCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GluestackUIProvider } from '../components/ui/gluestack-ui-provider';
import { SessionProvider, useSession } from '../auth/session';
import { AppearanceProvider } from '../data/appearance';
import { ApiError } from '../data/api';
import { installGlobalHandlers, reportError } from '../data/errorLog';
import { ErrorBoundary } from '../components/ErrorBoundary';
import { ErrorState } from '../components/states';
import { Screen } from '../components/Layout';

SplashScreen.preventAutoHideAsync().catch(() => undefined);
installGlobalHandlers();

const queryClient = new QueryClient({
  // Unerwartete Fehler bei Aktionen (kein Fachfehler vom Server) ins Fehlerprotokoll.
  mutationCache: new MutationCache({
    onError: (error) => {
      if (!(error instanceof ApiError)) reportError(error, { source: 'action' });
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Nur bei Netz- und Serverfehlern erneut versuchen; 4xx sind Fachfälle.
      retry: (count, error) => count < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
    },
  },
});

function RootNavigator() {
  const { state, retry } = useSession();
  useEffect(() => {
    if (state.status !== 'loading') SplashScreen.hideAsync().catch(() => undefined);
  }, [state.status]);
  if (state.status === 'loading') return null;
  if (state.status === 'unreachable') {
    return (
      <Screen title="DMZ Moodle" hasTabBar={false}>
        <ErrorState title="Server nicht erreichbar" error={state.error} onRetry={retry} />
      </Screen>
    );
  }
  const signedIn = state.status === 'signedIn';
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          {/* Session außen: Dialoge rendern im Portal des UI-Providers und brauchen die Sitzung auch. */}
          <SessionProvider>
            <AppearanceProvider>
              {(appearance) => (
                <GluestackUIProvider mode={appearance}>
                  <StatusBar style="auto" />
                  <RootNavigator />
                </GluestackUIProvider>
              )}
            </AppearanceProvider>
          </SessionProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
