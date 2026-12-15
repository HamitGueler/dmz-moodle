import React from 'react';
import { Plus, Trash2 } from 'lucide-react-native';
import { SortableList } from '../Sortable';
import { ActionButton, IconButton } from '../buttons';
import { TextField } from '../fields';
import { HStack } from '../ui/hstack';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import type { QuestionKind } from '../../data/types';
import { countGaps, GAP, PAIR_SEP } from '../../domain/scoring';
import { limits } from '../../domain/validation';

export type OptionDraft = { key: string; text: string; correct: boolean };
export type QuestionDraft = { key: string; kind: QuestionKind; prompt: string; points: string; options: OptionDraft[]; sampleAnswer: string; imageId: string | null; imageUrl: string | null };

let counter = 0;
export const newKey = () => `o${++counter}`;
export const blank = (n: number): OptionDraft[] => Array.from({ length: n }, () => ({ key: newKey(), text: '', correct: true }));

/** Neue Typen: Optionen sind Lösungen und immer „richtig“. */
export const solutionKinds: QuestionKind[] = ['Cloze', 'Matching', 'Ordering', 'ShortAnswer'];
export const isSolutionKind = (k: QuestionKind) => solutionKinds.includes(k);

/** Startwerte beim Wechsel auf einen der neuen Typen. */
export function initialOptions(kind: QuestionKind): OptionDraft[] {
  return kind === 'ShortAnswer' ? blank(1) : blank(kind === 'Cloze' ? 1 : 2);
}

/** Optionen, wie sie gespeichert werden: bei Lückentext genau so viele wie Lücken im Text. */
export function optionsToSend(q: QuestionDraft): { text: string; correct: boolean }[] {
  if (q.kind === 'Cloze') return Array.from({ length: countGaps(q.prompt) }, (_, i) => ({ text: q.options[i]?.text.trim() ?? '', correct: true }));
  return q.options.map((o) => ({ text: o.text.trim(), correct: o.correct }));
}

/** Eingabefelder für Lückentext, Zuordnung, Reihenfolge und Kurzantwort. */
export function SolutionFields({ question: q, n, onChange }: { question: QuestionDraft; n: number; onChange: (change: Partial<QuestionDraft>) => void }) {
  const setText = (k: string, text: string) => onChange({ options: q.options.map((o) => (o.key === k ? { ...o, text } : o)) });
  const add = () => onChange({ options: [...q.options, ...blank(1)] });
  const remove = (k: string) => onChange({ options: q.options.filter((o) => o.key !== k) });
  const min = q.kind === 'ShortAnswer' ? 1 : 2;
  const canAdd = q.options.length < limits.optionsMax;

  if (q.kind === 'Cloze') {
    const gaps = countGaps(q.prompt);
    return (
      <VStack className="gap-2">
        <Text size="sm" className="text-typography-600">{`Setze „${GAP}“ für jede Lücke in den Text. Unten stehen die Lösungen in der Reihenfolge der Lücken; mehrere erlaubte Schreibweisen mit „|“ trennen.`}</Text>
        {gaps === 0 && <Text size="sm" className="text-typography-500">Noch keine Lücke im Text.</Text>}
        {Array.from({ length: gaps }, (_, i) => {
          const o = q.options[i];
          return (
            <TextField
              key={i}
              label={`Lösung für Lücke ${i + 1}`}
              value={o?.text ?? ''}
              maxLength={limits.optionTextMax}
              placeholder="z. B. Fajr|Subh"
              onChangeText={(text) => {
                const next = Array.from({ length: Math.max(gaps, q.options.length) }, (_, n2) => q.options[n2] ?? blank(1)[0]!);
                next[i] = { ...next[i]!, text };
                onChange({ options: next });
              }}
            />
          );
        })}
      </VStack>
    );
  }

  if (q.kind === 'Matching') {
    return (
      <VStack className="gap-2">
        <Text size="sm" className="text-typography-600">Jedes Paar besteht aus einer linken und einer rechten Seite. Teilnehmende ordnen die rechten Seiten zu.</Text>
        {q.options.map((o, i) => {
          const at = o.text.indexOf(PAIR_SEP);
          const left = at < 0 ? o.text : o.text.slice(0, at);
          const right = at < 0 ? '' : o.text.slice(at + 1);
          return (
            <HStack key={o.key} className="items-end gap-2">
              <VStack className="flex-1"><TextField label={`Paar ${i + 1}, links`} value={left} maxLength={200} onChangeText={(v) => setText(o.key, v.replaceAll(PAIR_SEP, ' ') + PAIR_SEP + right)} /></VStack>
              <VStack className="flex-1"><TextField label={`Paar ${i + 1}, rechts`} value={right} maxLength={200} onChangeText={(v) => setText(o.key, left + PAIR_SEP + v.replaceAll(PAIR_SEP, ' '))} /></VStack>
              <IconButton icon={Trash2} label={`Paar ${i + 1} entfernen`} disabled={q.options.length <= min} onPress={() => remove(o.key)} />
            </HStack>
          );
        })}
        {canAdd && <ActionButton label="Paar hinzufügen" icon={Plus} variant="secondary" size="md" className="self-start" onPress={add} />}
      </VStack>
    );
  }

  if (q.kind === 'Ordering') {
    return (
      <VStack className="gap-2">
        <Text size="sm" className="text-typography-600">Trage die Einträge in der richtigen Reihenfolge ein oder ziehe sie. Teilnehmende sehen sie gemischt.</Text>
        <SortableList
          items={q.options.map((o) => ({ ...o, id: o.key }))}
          label={(o) => o.text || 'Eintrag'}
          onMove={(keys) => onChange({ options: keys.map((k) => q.options.find((o) => o.key === k)!).filter(Boolean) })}
          renderItem={(o, i, handle) => (
            <HStack className="items-end gap-2">
              {q.options.length > 1 && <VStack className="pb-3">{handle}</VStack>}
              <VStack className="flex-1"><TextField label={`Eintrag ${i + 1}`} value={o.text} maxLength={limits.optionTextMax} onChangeText={(v) => setText(o.key, v)} /></VStack>
              <IconButton icon={Trash2} label={`Eintrag ${i + 1} entfernen`} disabled={q.options.length <= min} onPress={() => remove(o.key)} />
            </HStack>
          )}
        />
        {canAdd && <ActionButton label="Eintrag hinzufügen" icon={Plus} variant="secondary" size="md" className="self-start" onPress={add} />}
      </VStack>
    );
  }

  // Kurzantwort
  return (
    <VStack className="gap-2">
      <Text size="sm" className="text-typography-600">Trifft die Antwort eine dieser Schreibweisen (Groß- und Kleinschreibung egal), gibt es volle Punkte. Alles andere bewertest du selbst.</Text>
      {q.options.map((o, i) => (
        <HStack key={o.key} className="items-end gap-2">
          <VStack className="flex-1"><TextField label={`Akzeptierte Antwort ${i + 1}`} value={o.text} maxLength={limits.optionTextMax} onChangeText={(v) => setText(o.key, v)} /></VStack>
          <IconButton icon={Trash2} label={`Antwort ${i + 1} entfernen`} disabled={q.options.length <= min} onPress={() => remove(o.key)} />
        </HStack>
      ))}
      {canAdd && <ActionButton label="Schreibweise hinzufügen" icon={Plus} variant="secondary" size="md" className="self-start" onPress={add} />}
      <TextField
        label="Musterlösung (optional)"
        hint="Sehen Teilnehmende erst nach ihrer Abgabe; hilft dir beim Bewerten."
        value={q.sampleAnswer}
        onChangeText={(sampleAnswer) => onChange({ sampleAnswer })}
        maxLength={limits.answerTextMax}
        multiline
      />
      <Text size="xs" className="text-typography-400">{`Frage ${n}`}</Text>
    </VStack>
  );
}
