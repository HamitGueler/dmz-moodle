import { Redirect } from 'expo-router';

/** /verwaltung führt zu den Kreisen, dem Bereich, den Lehrkräfte und Admins gemeinsam haben. */
export default function AdminIndex() {
  return <Redirect href="/verwaltung/kreise" />;
}
