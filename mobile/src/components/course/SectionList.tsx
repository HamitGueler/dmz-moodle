import React, { useState } from 'react';
import { ChevronDown, ChevronRight, Eye, EyeOff, FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { ActionButton } from '../buttons';
import { RowActions } from '../ActionMenu';
import { Tag } from '../badges';
import { ConfirmDialog, useNotify } from '../feedback';
import { TextField } from '../fields';
import { EmptyState, Panel } from '../Layout';
import { HStack } from '../ui/hstack';
import { Heading } from '../ui/heading';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { SortableList } from '../Sortable';
import { Icon } from '../ui/icon';
import { Pressable } from '../ui/pressable';
import { MaterialList } from './MaterialList';
import { QuizList } from '../quiz/QuizList';
import { coursePath } from '../../domain/paths';
import { errorMessage } from '../../data/api';
import type { CourseDetail, Section } from '../../data/types';
import type { useCourseActions } from '../../data/queries';
import { limits, sectionTitleError } from '../../domain/validation';

type Actions = ReturnType<typeof useCourseActions>;

/**
 * Abschnitte eines Kurses. Verwaltende können anlegen, umbenennen, per Griff verschieben, ausblenden
 * und löschen; Teilnehmende sehen nur sichtbare Abschnitte. Jeder Abschnitt enthält Material
 * (Texte, Links, Dateien) und Quizze (README, Abschnitt 5) und lässt sich zuklappen, damit lange
 * Kurse übersichtlich bleiben.
 */
export function SectionList({ course, actions }: { course: CourseDetail; actions: Actions }) {
  const editable = course.permissions.canEditContent;
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Section | null>(null);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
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


  if (sections.length === 0 && !editable) {
    return <EmptyState icon={FolderOpen} title="Noch keine Inhalte" text="Deine Lehrkraft stellt die Inhalte bald bereit." />;
  }

  return (
    <VStack className="gap-2">
      <SortableList
        items={sections}
        label={(s) => s.title}
        disabled={!editable || actions.reorder.isPending}
        onMove={(ids) => void run(() => actions.reorder.mutateAsync(ids))}
        renderItem={(s, i, handle) =>
          editingId === s.id ? (
            <SectionEditor
              initial={s}
              onCancel={() => setEditingId(null)}
              onSave={async (title, summary) => {
                await actions.updateSection.mutateAsync({ sectionId: s.id, input: { title, summary }, version: s.version });
                setEditingId(null);
              }}
            />
          ) : (
            <Panel className={`p-3 gap-1 ${s.visible ? '' : 'border-dashed bg-secondary-50'}`}>
              <HStack className="items-center gap-1">
                {editable && handle}
                <Pressable
                  onPress={() => setCollapsed((c) => ({ ...c, [s.id]: !c[s.id] }))}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: !collapsed[s.id] }}
                  accessibilityLabel={`${s.title} ${collapsed[s.id] ? 'aufklappen' : 'zuklappen'}`}
                  className="flex-1 min-h-10 flex-row items-center gap-2 rounded-lg px-1 data-[hover=true]:bg-secondary-50"
                >
                  <Icon as={collapsed[s.id] ? ChevronRight : ChevronDown} size="sm" className="text-typography-400" />
                  <Text size="sm" bold className="text-tertiary-800">{i + 1}</Text>
                  <Heading size="sm" className="text-typography-900 flex-shrink" numberOfLines={1}>{s.title}</Heading>
                  {!s.visible && <Tag label="Ausgeblendet" />}
                  {collapsed[s.id] && (
                    <Text size="xs" className="text-typography-400">
                      {[s.materials.length ? `${s.materials.length} Material` : '', s.quizzes.length ? `${s.quizzes.length} Quiz` : ''].filter(Boolean).join(' · ')}
                    </Text>
                  )}
                </Pressable>
                {editable && (
                  <RowActions
                    title={`Abschnitt „${s.title}“`}
                    actions={[
                      {
                        icon: s.visible ? EyeOff : Eye,
                        label: s.visible ? `${s.title} ausblenden` : `${s.title} einblenden`,
                        onPress: () => void run(() => actions.updateSection.mutateAsync({ sectionId: s.id, input: { visible: !s.visible }, version: s.version }), s.visible ? 'Abschnitt ausgeblendet' : 'Abschnitt sichtbar'),
                      },
                      { icon: Pencil, label: `${s.title} bearbeiten`, onPress: () => setEditingId(s.id) },
                      { icon: Trash2, tone: 'danger', label: `${s.title} löschen`, onPress: () => setToDelete(s) },
                    ]}
                  />
                )}
              </HStack>
              {!collapsed[s.id] && (
                <VStack className={`gap-1 ${editable ? 'pl-10' : 'pl-7'}`}>
                  {!!s.summary && <Text size="sm" className="text-typography-600">{s.summary}</Text>}
                  <MaterialList courseId={course.id} section={s} editable={editable} actions={actions} />
                  <QuizList base={coursePath(course)} section={s} manage={course.permissions.canManage} editable={editable} />
                </VStack>
              )}
            </Panel>
          )
        }
      />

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
          <ActionButton label="Abschnitt hinzufügen" icon={Plus} size="md" variant="secondary" onPress={() => setAdding(true)} className="self-start" />
        ))}

      <ConfirmDialog
        isOpen={!!toDelete}
        title="Abschnitt löschen?"
        message={`„${toDelete?.title ?? ''}“ wird mit allem Material und allen Dateien gelöscht. Das lässt sich nicht rückgängig machen.`}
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
