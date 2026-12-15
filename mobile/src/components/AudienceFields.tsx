import React from 'react';
import { Check, Plus } from 'lucide-react-native';
import { Banner } from './Layout';
import { HStack } from './ui/hstack';
import { Icon } from './ui/icon';
import { Pressable } from './ui/pressable';
import { Text } from './ui/text';
import { VStack } from './ui/vstack';
import { errorMessage } from '../data/api';
import { useCircles } from '../data/queries';
import type { CourseAudience } from '../data/types';
import { useIsWide } from '../theme/useLayout';

export type AudienceValue = { audience: CourseAudience; circleIds: string[] };

/** Ohne Kreis gilt der Kurs als „nur mit Kursschlüssel“; das Backend prüft dasselbe. */
export const audienceError = (v: AudienceValue) => (v.audience === 'Circles' && v.circleIds.length === 0 ? 'Bitte mindestens einen Kreis auswählen.' : undefined);

/**
 * Zielgruppe eines Kurses (README, Abschnitt 5 „Kreise“): Kreise als Mehrfachauswahl. Bestätigte
 * Mitglieder dieser Kreise sehen den veröffentlichten Kurs ohne Schlüssel; alle anderen kommen nur mit
 * dem Kursschlüssel hinein. Ohne Kreis ist der Kurs ein reiner Schlüsselkurs.
 */
export function AudienceFields({ value, onChange, error }: { value: AudienceValue; onChange: (v: AudienceValue) => void; error?: string }) {
  const circles = useCircles();
  const wide = useIsWide();
  const toggle = (id: string) => {
    const circleIds = value.circleIds.includes(id) ? value.circleIds.filter((x) => x !== id) : [...value.circleIds, id];
    onChange({ audience: circleIds.length > 0 ? 'Circles' : 'Enrolled', circleIds });
  };
  return (
    <VStack className="gap-2" accessibilityRole="list" accessibilityLabel="Kreise auswählen">
      <Text bold size="sm" className="text-typography-900">Für welche Kreise?</Text>
      {circles.isError ? (
        <Banner tone="danger">{errorMessage(circles.error)}</Banner>
      ) : (
        <HStack className="gap-2 flex-wrap">
          {(circles.data ?? []).map((c) => {
            const checked = value.circleIds.includes(c.id);
            return (
              <Pressable
                key={c.id}
                onPress={() => toggle(c.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                accessibilityLabel={c.name}
                className={`${wide ? 'min-h-9' : 'min-h-12'} px-3 flex-row items-center gap-2 rounded-lg border ${checked ? 'bg-tertiary-100 border-tertiary-500' : 'bg-background-0 border-outline-200 data-[hover=true]:border-outline-300'} data-[focus-visible=true]:border-primary-500`}
              >
                {/* Nicht gewählt: Plus statt unsichtbarem Haken, sonst wirkt der Abstand links leer. */}
                <Icon as={checked ? Check : Plus} size="sm" className={checked ? 'text-tertiary-800' : 'text-typography-400'} />
                <Text size="sm" className={checked ? 'text-tertiary-800 font-semibold' : 'text-typography-700'}>{c.name}</Text>
              </Pressable>
            );
          })}
        </HStack>
      )}
      <Text size="xs" className="text-typography-500">
        {value.circleIds.length > 0
          ? 'Bestätigte Mitglieder dieser Kreise sehen den Kurs ohne Schlüssel. Andere kommen nur mit dem Kursschlüssel hinein.'
          : 'Kein Kreis gewählt: Teilnehmen geht nur mit dem Kursschlüssel oder wenn du Personen einträgst.'}
      </Text>
      {circles.data?.length === 0 && <Text size="sm" className="text-typography-500">Es gibt noch keine Kreise. Die Verwaltung legt sie an.</Text>}
      {!!error && <Text size="sm" className="text-error-600">{error}</Text>}
    </VStack>
  );
}
