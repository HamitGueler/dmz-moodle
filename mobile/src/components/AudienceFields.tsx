import React from 'react';
import { Check } from 'lucide-react-native';
import { SelectField } from './fields';
import { Banner } from './Layout';
import { HStack } from './ui/hstack';
import { Icon } from './ui/icon';
import { Pressable } from './ui/pressable';
import { Text } from './ui/text';
import { VStack } from './ui/vstack';
import { errorMessage } from '../data/api';
import { useCircles } from '../data/queries';
import type { CourseAudience } from '../data/types';
import { audienceDescription, audienceLabel } from '../domain/format';

export type AudienceValue = { audience: CourseAudience; circleIds: string[] };

/** Prüft die Zielgruppe wie das Backend: Kreiskurse brauchen mindestens einen Kreis. */
export const audienceError = (v: AudienceValue) => (v.audience === 'Circles' && v.circleIds.length === 0 ? 'Bitte mindestens einen Kreis auswählen.' : undefined);

/**
 * Zielgruppe eines Kurses: Auswahl (Select) plus, bei „Bestimmte Kreise“, Mehrfachauswahl der Kreise
 * als Kästchen. Gemeinschafts- und Kreiskurse sind ohne Schlüssel sichtbar, sobald veröffentlicht.
 */
export function AudienceFields({ value, onChange, error }: { value: AudienceValue; onChange: (v: AudienceValue) => void; error?: string }) {
  const circles = useCircles();
  const toggle = (id: string) =>
    onChange({ ...value, circleIds: value.circleIds.includes(id) ? value.circleIds.filter((x) => x !== id) : [...value.circleIds, id] });
  return (
    <VStack className="gap-3">
      <SelectField<CourseAudience>
        label="Wer sieht den Kurs?"
        value={value.audience}
        onChange={(audience) => onChange({ audience, circleIds: audience === 'Circles' ? value.circleIds : [] })}
        options={(['Enrolled', 'Community', 'Circles'] as const).map((a) => ({ value: a, label: audienceLabel[a], description: audienceDescription[a] }))}
      />
      {value.audience === 'Circles' &&
        (circles.isError ? (
          <Banner tone="danger">{errorMessage(circles.error)}</Banner>
        ) : (
          <VStack className="gap-2" accessibilityRole="list" accessibilityLabel="Kreise auswählen">
            <Text bold size="sm" className="text-typography-900">Kreise</Text>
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
                    className={`min-h-12 px-4 flex-row items-center gap-2 rounded-xl border ${checked ? 'bg-tertiary-100 border-tertiary-500' : 'bg-background-0 border-outline-200 data-[hover=true]:border-outline-300'} data-[focus-visible=true]:border-primary-500`}
                  >
                    <Icon as={Check} size="sm" className={checked ? 'text-tertiary-800' : 'text-transparent'} />
                    <Text size="sm" className={checked ? 'text-tertiary-800 font-semibold' : 'text-typography-700'}>{c.name}</Text>
                  </Pressable>
                );
              })}
            </HStack>
            {circles.data?.length === 0 && <Text size="sm" className="text-typography-500">Es gibt noch keine Kreise. Die Verwaltung legt sie an.</Text>}
            {!!error && <Text size="sm" className="text-error-600">{error}</Text>}
          </VStack>
        ))}
    </VStack>
  );
}
