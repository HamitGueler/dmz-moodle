import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, FolderOpen, Layers, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { ActionButton, IconButton } from '../buttons';
import { Tag } from '../badges';
import { ConfirmDialog, useNotify } from '../feedback';
import { TextField } from '../fields';
import { EmptyState, Panel } from '../Layout';
import { HStack } from '../ui/hstack';
import { Heading } from '../ui/heading';
import { Icon } from '../ui/icon';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { FadeIn } from '../motion';
import { errorMessage } from '../../data/api';
import type { CourseDetail, Section } from '../../data/types';
import type { useCourseActions } from '../../data/queries';
import { limits, sectionTitleError } from '../../domain/validation';

type Actions = ReturnType<typeof useCourseActions>;

/**
 * Abschnitte eines Kurses. Verwaltende können anlegen, umbenennen, verschieben, ausblenden und
 * löschen; Teilnehmende sehen nur sichtbare Abschnitte. Inhalte (Material, Aufgaben, Quizze)
 * kommen in den nächsten Schritten dazu (README, Abschnitt 2).
 */
export function SectionList({ course, actions }: { course: CourseDetail; actions: Actions }) {
  const editable = course.permissions.canEditContent;
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Section | null>(null);
  const notify = useNotify();
  const sections = course.sections;

  const run = async (fn: () => Promise<unknown>, success?: string) => {
    try {
      await fn();
      if (success) notify('success', success);
    } catch (e) {
      notify('error', 'Nicht gespeichert', errorMessage(e));
    }
  };

  const move = (index: number, delta: number) => {
    const ids = sections.map((s) => s.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + delta, 0, moved!);
    return run(() => actions.reorder.mutateAsync(ids));
  };

  if (sections.length === 0 && !editable) {
    return <EmptyState icon={FolderOpen} title="Noch keine Inhalte" text="Deine Lehrkraft stellt die Inhalte bald bereit." />;
  }

  return (
    <VStack className="gap-3">
      {sections.map((s, i) => (
        <FadeIn key={s.id} index={i}>
          {editingId === s.id ? (
            <SectionEditor
              initial={s}
              onCancel={() => setEditingId(null)}
              onSave={async (title, summary) => {
                await actions.updateSection.mutateAsync({ sectionId: s.id, input: { title, summary }, version: s.version });
                setEditingId(null);
              }}
            />
          ) : (
            <Panel className={`p-4 ${s.visible ? '' : 'border-dashed bg-secondary-50'}`}>
              <HStack className="items-start gap-3">
                <VStack className="w-9 h-9 rounded-xl bg-tertiary-100 items-center justify-center mt-0.5">
                  <Text bold className="text-tertiary-800">{i + 1}</Text>
                </VStack>
                <VStack className="flex-1 gap-1">
                  <HStack className="items-center gap-2 flex-wrap">
                    <Heading size="sm" className="text-typography-900">{s.title}</Heading>
                    {!s.visible && <Tag label="Ausgeblendet" />}
                  </HStack>
                  {!!s.summary && <Text size="sm" className="text-typography-600">{s.summary}</Text>}
                  <HStack className="items-center gap-2 mt-2 p-3 rounded-xl bg-background-50 border border-dashed border-outline-200">
                    <Icon as={Layers} size="sm" className="text-typography-400" />
                    <Text size="xs" className="text-typography-500 flex-1">
                      {editable ? 'Material, Aufgaben und Quizze kannst du hier im nächsten Ausbauschritt hinzufügen.' : 'Noch keine Inhalte in diesem Abschnitt.'}
                    </Text>
                  </HStack>
                </VStack>
              </HStack>
              {editable && (
                <HStack className="justify-end gap-1 mt-1 flex-wrap">
                  <IconButton icon={ArrowUp} label={`${s.title} nach oben`} disabled={i === 0 || actions.reorder.isPending} onPress={() => move(i, -1)} />
                  <IconButton icon={ArrowDown} label={`${s.title} nach unten`} disabled={i === sections.length - 1 || actions.reorder.isPending} onPress={() => move(i, 1)} />
                  <IconButton
                    icon={s.visible ? EyeOff : Eye}
                    label={s.visible ? `${s.title} ausblenden` : `${s.title} einblenden`}
                    onPress={() => run(() => actions.updateSection.mutateAsync({ sectionId: s.id, input: { visible: !s.visible }, version: s.version }), s.visible ? 'Abschnitt ausgeblendet' : 'Abschnitt sichtbar')}
                  />
                  <IconButton icon={Pencil} label={`${s.title} bearbeiten`} onPress={() => setEditingId(s.id)} />
                  <IconButton icon={Trash2} tone="danger" label={`${s.title} löschen`} onPress={() => setToDelete(s)} />
                </HStack>
              )}
            </Panel>
          )}
        </FadeIn>
      ))}

      {editable &&
        (adding ? (
          <SectionEditor
            onCancel={() => setAdding(false)}
            onSave={async (title, summary) => {
              await actions.addSection.mutateAsync({ title, summary, visible: true });
              setAdding(false);
              notify('success', 'Abschnitt angelegt');
            }}
          />
        ) : (
          <ActionButton label="Abschnitt hinzufügen" icon={Plus} variant="secondary" onPress={() => setAdding(true)} className="self-start" />
        ))}

      <ConfirmDialog
        isOpen={!!toDelete}
        title="Abschnitt löschen?"
        message={`„${toDelete?.title ?? ''}“ wird mit allen Inhalten gelöscht. Das lässt sich nicht rückgängig machen.`}
        confirmLabel="Löschen"
        destructive
        onConfirm={() => toDelete && run(() => actions.deleteSection.mutateAsync(toDelete.id), 'Abschnitt gelöscht')}
        onClose={() => setToDelete(null)}
      />
    </VStack>
  );
}

function SectionEditor({ initial, onSave, onCancel }: { initial?: Section; onSave: (title: string, summary: string) => Promise<void>; onCancel: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [summary, setSummary] = useState(initial?.summary ?? '');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const e = sectionTitleError(title);
    setError(e);
    if (e) return;
    setBusy(true);
    try {
      await onSave(title.trim(), summary.trim());
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };
  return (
    <Panel className="p-4 gap-3 border-primary-300">
      <TextField label="Titel des Abschnitts" value={title} onChangeText={setTitle} maxLength={limits.sectionTitleMax} placeholder="z. B. Woche 1: Einführung" error={error} autoFocus />
      <TextField label="Beschreibung (optional)" value={summary} onChangeText={setSummary} multiline />
      <HStack className="gap-3 justify-end">
        <ActionButton label="Abbrechen" variant="secondary" size="md" onPress={onCancel} />
        <ActionButton label="Speichern" size="md" onPress={save} busy={busy} />
      </HStack>
    </Panel>
  );
}
