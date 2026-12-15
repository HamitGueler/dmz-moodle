import { Redirect } from 'expo-router';

/** „/“ leitet auf die Kursübersicht: Startseite und Kursliste sind eine Seite (README, Abschnitt 3 „Navigation“). */
export default function HomeRedirect() {
  return <Redirect href="/kurse" />;
}
