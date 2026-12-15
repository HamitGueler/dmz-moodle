import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { KeyRound } from 'lucide-react-native';
import { ActionButton } from '../../../components/buttons';
import { Banner, Panel, Screen } from '../../../components/Layout';
import { TextField } from '../../../components/fields';
import { Center } from '../../../components/ui/center';
import { Icon } from '../../../components/ui/icon';
import { Text } from '../../../components/ui/text';
import { errorMessage } from '../../../data/api';
import { isPreview } from '../../../data/config';
import { useEnroll } from '../../../data/queries';
import { useUp } from '../../../navigation/courseRoute';
import { formatEnrollmentKey, limits, normalizeEnrollmentKey } from '../../../domain/validation';

/** Kurs beitreten per Schlüssel; über einen Link (…/kurse/beitreten?schluessel=K7QM4XPA) vorausgefüllt. */
export default function JoinCourseScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ schluessel?: string }>();
  const [key, setKey] = useState(params.schluessel ? formatEnrollmentKey(normalizeEnrollmentKey(params.schluessel)) : '');
  const [error, setError] = useState<string | null>(null);
  const enroll = useEnroll();
  const back = useUp('/kurse');

  const submit = async () => {
    const normalized = normalizeEnrollmentKey(key);
    if (normalized.length !== limits.enrollmentKeyLength) {
      setError('Der Kursschlüssel hat 8 Zeichen, z. B. K7QM-4XPA.');
      return;
    }
    setError(null);
    try {
      const result = await enroll.mutateAsync(normalized);
      router.replace(`/kurse/${result.courseId}`); // Name folgt beim Laden
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Screen title="Kurs beitreten" onBack={back} breadcrumbs={[{ label: 'Kurse', href: '/kurse' }, { label: 'Kurs beitreten' }]}>
      <Panel className="gap-4 p-5">
        <Center className="w-14 h-14 rounded-2xl bg-tertiary-100 self-start">
          <Icon as={KeyRound} size="xl" className="text-tertiary-700" />
        </Center>
        <Text className="text-typography-600">Gib den Kursschlüssel ein, den du von deiner Lehrkraft bekommen hast. Groß- und Kleinschreibung ist egal.</Text>
        {isPreview && <Banner tone="neutral">Vorschau: Probiere den Schlüssel S1RA-7MKA.</Banner>}
        <TextField
          label="Kursschlüssel"
          value={key}
          onChangeText={(v) => setKey(v.toUpperCase())}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={11}
          placeholder="XXXX-XXXX"
          onSubmitEditing={submit}
          error={error ?? undefined}
        />
        <ActionButton label="Beitreten" onPress={submit} busy={enroll.isPending} />
      </Panel>
    </Screen>
  );
}
