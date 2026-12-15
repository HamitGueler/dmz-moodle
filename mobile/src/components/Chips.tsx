import React from 'react';
import { Platform, ScrollView } from 'react-native';
import { HStack } from './ui/hstack';
import { Pressable } from './ui/pressable';
import { Text } from './ui/text';
import { useIsWide } from '../theme/useLayout';

/** Filter-Chips (Einfachauswahl) für Listen, horizontal scrollbar, Touch-Ziel ≥ 44 dp. */
export function Chips<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  const wide = useIsWide();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} accessibilityLabel={label} accessibilityRole="radiogroup" {...({ dataSet: { scrollX: "1" } } as object)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active, checked: active }}
            accessibilityLabel={o.label}
            className={`${wide ? 'min-h-9 px-3' : 'min-h-12 px-4'} justify-center rounded-full border ${active ? 'bg-primary-500 border-primary-500' : 'bg-background-0 border-outline-200 data-[hover=true]:border-outline-300'} data-[focus-visible=true]:border-primary-500`}
          >
            <Text size="sm" className={active ? 'text-typography-0 font-semibold' : 'text-typography-700 font-medium'}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/**
 * Reiter innerhalb einer Seite (z. B. Inhalte / Teilnehmende). Am Handy über die volle Breite,
 * ab 900 px kompakt links mit Unterstrich (README, Abschnitt 3 „Dichte“).
 */
const NO_OUTLINE = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : undefined;

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  const wide = useIsWide();
  if (wide)
    return (
      <HStack className="gap-1 border-b border-outline-200" accessibilityRole="tablist">
        {options.map((o) => {
          const active = o.value === value;
          return (
            <Pressable
              key={o.value}
              onPress={() => onChange(o.value)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={o.label}
              // Kein Browser-Fokusrahmen (wirkte nach dem Klick wie ein schwarzer Kasten); Tastaturfokus zeigt der helle Hintergrund.
              style={NO_OUTLINE}
              className={`min-h-10 px-3 items-center justify-center border-b-2 -mb-px rounded-t-md ${active ? 'border-primary-500' : 'border-transparent data-[hover=true]:border-outline-300'} data-[focus-visible=true]:bg-secondary-100`}
            >
              <Text size="sm" className={active ? 'text-primary-500 font-semibold' : 'text-typography-600 font-medium'}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </HStack>
    );
  // Am Handy: bis zwei Reiter über die volle Breite, ab drei waagerecht wischbar (keine gequetschten Beschriftungen).
  const scroll = options.length > 2;
  const items = options.map((o) => {
    const active = o.value === value;
    return (
      <Pressable
        key={o.value}
        onPress={() => onChange(o.value)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        accessibilityLabel={o.label}
        className={`${scroll ? 'px-4' : 'flex-1'} min-h-12 items-center justify-center rounded-xl ${active ? 'bg-background-0' : 'data-[hover=true]:bg-secondary-200'}`}
      >
        <Text size="sm" numberOfLines={1} className={active ? 'text-typography-900 font-bold' : 'text-typography-600 font-medium'}>
          {o.label}
        </Text>
      </Pressable>
    );
  });
  if (scroll)
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" {...({ dataSet: { scrollX: '1' } } as object)} className="rounded-2xl bg-secondary-100" contentContainerStyle={{ padding: 4, gap: 4 }}>
        {items}
      </ScrollView>
    );
  return (
    <HStack className="p-1 rounded-2xl bg-secondary-100 gap-1" accessibilityRole="tablist">
      {items}
    </HStack>
  );
}
