import React from 'react';
import { Check, Circle, CircleCheck, Square, SquareCheck, X } from 'lucide-react-native';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Pressable } from '../ui/pressable';
import { Text } from '../ui/text';

type Props = {
  text: string;
  multiple: boolean;
  selected: boolean;
  onPress?: () => void;
  /** Nach der Abgabe bzw. für Verwaltende: ist diese Option richtig? null = nicht bekannt. */
  correct?: boolean | null;
  disabled?: boolean;
};

/**
 * Antwortoption im Quiz: ganze Zeile antippbar (≥ 48 dp), Einfachauswahl als Radio, Mehrfachauswahl als
 * Checkbox. Nach der Abgabe zeigt Farbe plus Symbol und Text, ob die Option richtig war (nie Farbe allein).
 */
export function ChoiceOption({ text, multiple, selected, onPress, correct = null, disabled }: Props) {
  const reveal = correct !== null;
  const tone = !reveal
    ? selected
      ? 'border-primary-500 bg-primary-50'
      : 'border-outline-200 bg-background-0 data-[hover=true]:border-outline-300'
    : correct
      ? 'border-success-500 bg-success-50'
      : selected
        ? 'border-error-500 bg-error-50'
        : 'border-outline-200 bg-background-0';
  const icon = multiple ? (selected ? SquareCheck : Square) : selected ? CircleCheck : Circle;
  const verdict = reveal ? (correct ? 'richtige Antwort' : selected ? 'falsch gewählt' : '') : '';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole={multiple ? 'checkbox' : 'radio'}
      accessibilityState={{ checked: selected, selected, disabled: disabled || !onPress }}
      accessibilityLabel={[text, verdict].filter(Boolean).join(', ')}
      className={`min-h-12 px-3 py-2.5 rounded-xl border flex-row items-center gap-3 ${tone} data-[focus-visible=true]:border-primary-500`}
    >
      <Icon as={icon} size="md" className={selected ? 'text-primary-600' : 'text-typography-400'} />
      <Text className="flex-1 text-typography-900">{text}</Text>
      {reveal && (correct || selected) && (
        <HStack className="items-center gap-1">
          <Icon as={correct ? Check : X} size="sm" className={correct ? 'text-success-700' : 'text-error-700'} />
          <Text size="xs" bold className={correct ? 'text-success-700' : 'text-error-700'}>{correct ? 'Richtig' : 'Falsch'}</Text>
        </HStack>
      )}
    </Pressable>
  );
}
