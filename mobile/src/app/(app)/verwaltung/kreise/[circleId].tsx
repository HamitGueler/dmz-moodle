import { useLocalSearchParams } from 'expo-router';
import { AdminScreen } from '../../../../components/admin/AdminScreen';
import { useCleanUrl } from '../../../../navigation/useCleanUrl';

/** /verwaltung/kreise/{id}: ein Kreis mit Bestätigungen, „Person hinzufügen“ und Mitgliedern. */
export default function CircleRoute() {
  const { circleId } = useLocalSearchParams<{ circleId: string }>();
  useCleanUrl({ circleId });
  return <AdminScreen tab="kreise" circleId={circleId} />;
}
