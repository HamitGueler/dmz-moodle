import React, { useState } from 'react';
import type { NativeSyntheticEvent, TextInputSelectionChangeEventData } from 'react-native';
import { Bold, Heading2, Italic, Link2, List, ListOrdered, Quote } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { IconButton } from '../buttons';
import { Segmented } from '../Chips';
import { Markdown } from '../Markdown';
import { HStack } from '../ui/hstack';
import { Text } from '../ui/text';
import { Textarea, TextareaInput } from '../ui/textarea';
import { VStack } from '../ui/vstack';
import { applyFormat, type Format, type Selection } from '../../domain/markdown';
import { limits } from '../../domain/validation';
import { useIsWide } from '../../theme/useLayout';

const tools: { format: Format; icon: LucideIcon; label: string }[] = [
  { format: 'heading', icon: Heading2, label: 'Überschrift' },
  { format: 'bold', icon: Bold, label: 'Fett' },
  { format: 'italic', icon: Italic, label: 'Kursiv' },
  { format: 'list', icon: List, label: 'Aufzählung' },
  { format: 'ordered', icon: ListOrdered, label: 'Nummerierte Liste' },
  { format: 'quote', icon: Quote, label: 'Zitat' },
  { format: 'link', icon: Link2, label: 'Link' },
];

/**
 * Markdown-Editor für Lernmaterial: Werkzeugleiste, Textfeld und Vorschau. Am Handy umschaltbar
 * („Schreiben“ / „Vorschau“), ab Tablet-Breite nebeneinander.
 */
export function MarkdownEditor({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const wide = useIsWide();
  const [mode, setMode] = useState<'write' | 'preview'>('write');
  const [selection, setSelection] = useState<Selection>({ start: value.length, end: value.length });
  // Nur direkt nach einem Werkzeug gesetzt, damit die Auswahl beim Tippen frei bleibt.
  const [forced, setForced] = useState<Selection | undefined>();

  const format = (f: Format) => {
    const next = applyFormat(value, selection, f);
    onChange(next.text);
    setSelection(next.selection);
    setForced(next.selection);
    setMode('write');
  };

  const editor = (
    <VStack className="flex-1 gap-2">
      <HStack className="flex-wrap gap-0.5 rounded-xl bg-secondary-100 p-1" accessibilityRole="toolbar" accessibilityLabel="Formatierung">
        {tools.map((t) => (
          <IconButton key={t.format} icon={t.icon} label={t.label} onPress={() => format(t.format)} />
        ))}
      </HStack>
      <Textarea className={`bg-background-0 rounded-xl min-h-60 ${error ? 'border-error-600' : 'border-outline-200'}`} size="lg">
        <TextareaInput
          value={value}
          onChangeText={onChange}
          selection={forced}
          onSelectionChange={(e: NativeSyntheticEvent<TextInputSelectionChangeEventData>) => {
            setSelection(e.nativeEvent.selection);
            if (forced) setForced(undefined);
          }}
          maxLength={limits.materialBodyMax}
          placeholder={'## Überschrift\n\nText mit **fett** und *kursiv*.\n\n- Punkt eins\n- Punkt zwei'}
          accessibilityLabel="Text (Markdown)"
          className="text-base font-mono min-h-60"
          textAlignVertical="top"
        />
      </Textarea>
      {!!error && <Text size="sm" className="text-error-600">{error}</Text>}
    </VStack>
  );
  const preview = (
    <VStack className="flex-1 gap-2 rounded-xl border border-outline-200 bg-background-50 p-4 min-h-60" accessibilityLabel="Vorschau">
      {value.trim() ? <Markdown source={value} /> : <Text className="text-typography-400">Die Vorschau erscheint, sobald du schreibst.</Text>}
    </VStack>
  );

  if (wide)
    return (
      <HStack className="gap-4 items-stretch">
        {editor}
        <VStack className="flex-1 gap-2">
          <Text size="sm" bold className="text-typography-600 mt-3">Vorschau</Text>
          {preview}
        </VStack>
      </HStack>
    );
  return (
    <VStack className="gap-3">
      <Segmented
        value={mode}
        onChange={setMode}
        options={[
          { value: 'write', label: 'Schreiben' },
          { value: 'preview', label: 'Vorschau' },
        ]}
      />
      {mode === 'write' ? editor : preview}
    </VStack>
  );
}
