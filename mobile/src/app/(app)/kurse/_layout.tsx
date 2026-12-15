import { Stack } from 'expo-router';

// Kursliste liegt immer unter einem geöffneten Kurs: „Zurück“ führt dann zur Liste, und die
// Kurs-ID landet nicht zusätzlich als ?id=… in der Adresse.
export const unstable_settings = { initialRouteName: 'index' };

export default function SectionLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
