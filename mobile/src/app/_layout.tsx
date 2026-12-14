import '../../global.css';
import React, { useEffect } from 'react';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GluestackUIProvider } from '../components/ui/gluestack-ui-provider';
import { SessionProvider, useSession } from '../auth/session';
import { AppearanceProvider } from '../data/appearance';
import { ApiError } from '../data/api';
import { ErrorBoundary } from '../components/ErrorBoundary';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Nur bei Netz- und Serverfehlern erneut versuchen; 4xx sind Fachfälle.
      retry: (count, error) => count < 2 && error instanceof ApiError && (error.status === 0 || error.status >= 500),
    },
  },
});

function RootNavigator() {
  const { state } = useSession();
  useEffect(() => {
    if (state.status !== 'loading') SplashScreen.hideAsync().catch(() => undefined);
  }, [state.status]);
  if (state.status === 'loading') return null;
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
          <AppearanceProvider>
            {(appearance) => (
              <GluestackUIProvider mode={appearance}>
                <StatusBar style="auto" />
                <SessionProvider>
                  <RootNavigator />
                </SessionProvider>
              </GluestackUIProvider>
            )}
          </AppearanceProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
