import React from 'react';
import { Redirect, Tabs, usePathname } from 'expo-router';
import { BottomBar, SideBar } from '../../navigation/NavBar';
import { useUser } from '../../auth/session';
import { useIsWide } from '../../theme/useLayout';
import { canAssignCircles } from '../../domain/rules';

/** Bereich nach der Anmeldung: Tabs unten (Handy) bzw. Seitenleiste (ab 900 px). */
export default function AppLayout() {
  const wide = useIsWide();
  const user = useUser();
  const pathname = usePathname();
  // Startpasswort (vom Admin vergeben) muss zuerst geändert werden.
  if (user.mustChangePassword && pathname !== '/profil/passwort') return <Redirect href="/profil/passwort" />;
  return (
    <Tabs
      tabBar={(props) => (wide ? <SideBar {...props} /> : <BottomBar {...props} />)}
      screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: 'transparent' } }}
    >
      <Tabs.Screen name="index" options={{ title: 'Start', href: null }} />
      <Tabs.Screen name="kurse" options={{ title: 'Kurse' }} />
      <Tabs.Screen name="verwaltung" options={{ title: 'Verwaltung', href: canAssignCircles(user.role) ? undefined : null }} />
      <Tabs.Screen name="profil" options={{ title: 'Profil' }} />
    </Tabs>
  );
}
