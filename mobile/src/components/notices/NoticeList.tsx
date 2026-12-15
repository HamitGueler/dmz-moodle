import React, { useState } from 'react';
import { CalendarClock, Megaphone, Pencil, Plus, Trash2 } from 'lucide-react-native';
import { RowActions } from '../ActionMenu';
import { Tag } from '../badges';
import { ActionButton } from '../buttons';
import { ConfirmDialog, useNotify } from '../feedback';
import { Panel } from '../Layout';
import { LoadingList } from '../states';
import { Heading } from '../ui/heading';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Pressable } from '../ui/pressable';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { NoticeEditor } from './NoticeEditor';
import { errorMessage } from '../../data/api';
import { type NoticeTarget, useNoticeActions, useNotices } from '../../data/queries';
import type { Notice } from '../../data/types';
import { formatDateTime } from '../../domain/format';
import { shortDay } from '../../domain/notices';

/** Kurzinfo unter dem Titel: Termin und wann der Hinweis verschwindet. */
export function noticeMeta(n: Pick<Notice, 'dueAt' | 'expiresAt' | 'expired'>, now: Date = new Date()): string {
  const parts: string[] = [];
  if (n.dueAt) parts.push(`Termin: ${formatDateTime(n.dueAt)}`);
  if (n.expired) parts.push('abgelaufen, nur für dich sichtbar');
  else if (n.expiresAt) parts.push(`verschwindet ${shortDay(n.expiresAt, now) === 'heute' ? 'heute' : `nach ${shortDay(n.expiresAt, now)}`}`);
  return parts.join(' · ');
}

/**
 * Hinweise eines Kurses oder Kreises (README, Abschnitt 5 „Hinweise und Fristen“). Wer schreiben darf,
 * legt an, ändert und löscht; abgelaufene Hinweise sieht nur er (zum Aufräumen oder Verlängern).
 * Ohne Hinweise sehen Teilnehmende nichts (kein leerer Kasten).
 */
export function NoticeList({ target, canPost, placeholder }: { target: NoticeTarget; canPost: boolean; placeholder: string }) {
  const notices = useNotices(target);
  const actions = useNoticeActions(target);
  const notify = useNotify();
  const [editing, setEditing] = useState<Notice | 'new' | null>(null);
  const [toDelete, setToDelete] = useState<Notice | null>(null);
  const items = notices.data ?? [];

  if (notices.isPending) return canPost ? <LoadingList rows={1} label="Hinweise werden geladen" /> : null;
  if (notices.isError)
    return (
      <Panel className="flex-row items-center gap-3">
        <Text size="sm" className="flex-1 text-error-600">Hinweise konnten nicht geladen werden.</Text>
        <ActionButton label="Erneut" size="sm" variant="secondary" onPress={() => void notices.refetch()} />
      </Panel>
    );
  if (items.length === 0 && !canPost) return null;

  return (
    <VStack className="gap-2" accessibilityLabel="Hinweise">
      <HStack className="items-center gap-2 min-h-10">
        <Icon as={Megaphone} size="sm" className="text-secondary-900" />
        <Heading size="sm" className="flex-1" accessibilityRole="header">Hinweise</Heading>
        {canPost && editing === null && <ActionButton label="Hinweis hinzufügen" icon={Plus} size="sm" variant="ghost" onPress={() => setEditing('new')} />}
      </HStack>
      {editing === 'new' && (
        <NoticeEditor
          placeholder={placeholder}
          onCancel={() => setEditing(null)}
          onSave={async (input) => {
            await actions.create.mutateAsync(input);
            setEditing(null);
            notify('success', 'Hinweis veröffentlicht');
          }}
        />
      )}
      {items.length === 0 && editing === null && (
        <Text size="sm" className="text-typography-500">Noch keine Hinweise. Zum Beispiel: „{placeholder}“, mit Ablaufdatum, damit er von selbst verschwindet.</Text>
      )}
      {items.map((n) =>
        editing !== 'new' && editing?.id === n.id ? (
          <NoticeEditor
            key={n.id}
            initial={n}
            placeholder={placeholder}
            onCancel={() => setEditing(null)}
            onSave={async (input) => {
              await actions.update.mutateAsync({ id: n.id, input, version: n.version });
              setEditing(null);
              notify('success', 'Hinweis gespeichert');
            }}
          />
        ) : (
          <NoticeItem
            key={n.id}
            notice={n}
            actions={
              n.canEdit ? (
                <RowActions
                  title={`Hinweis „${n.title}“`}
                  actions={[
                    { icon: Pencil, label: `${n.title} bearbeiten`, onPress: () => setEditing(n) },
                    { icon: Trash2, tone: 'danger', label: `${n.title} löschen`, onPress: () => setToDelete(n) },
                  ]}
                />
              ) : null
            }
          />
        ),
      )}
      <ConfirmDialog
        isOpen={!!toDelete}
        title="Hinweis löschen?"
        message={`„${toDelete?.title ?? ''}“ wird für alle entfernt.`}
        confirmLabel="Löschen"
        destructive
        onConfirm={async () => {
          if (!toDelete) return;
          try {
            await actions.remove.mutateAsync(toDelete.id);
            notify('success', 'Hinweis gelöscht');
          } catch (e) {
            notify('error', 'Nicht gelöscht', errorMessage(e));
          }
        }}
        onClose={() => setToDelete(null)}
      />
    </VStack>
  );
}

/** Ein Hinweis als Zeile; mit source z. B. „Tajwid für Anfänger“ oder „Kreis: Schwesternkreis“. */
export function NoticeItem({ notice: n, source, actions, onPress }: { notice: Notice; source?: string; actions?: React.ReactNode; onPress?: () => void }) {
  const meta = noticeMeta(n);
  const content = (
    <HStack className={`items-start gap-3 ${n.expired ? 'opacity-60' : ''}`}>
      <VStack className={`w-8 h-8 rounded-lg items-center justify-center ${n.dueAt ? 'bg-tertiary-100' : 'bg-secondary-100'}`}>
        <Icon as={n.dueAt ? CalendarClock : Megaphone} size="sm" className="text-secondary-900" />
      </VStack>
      <VStack className="flex-1 min-w-0 gap-0.5">
        <HStack className="items-center gap-2 flex-wrap">
          <Text bold size="sm" className="text-typography-900 shrink">{n.title}</Text>
          {n.expired && <Tag label="Abgelaufen" />}
        </HStack>
        {!!source && <Text size="xs" numberOfLines={1} className="text-primary-500 font-medium">{source}</Text>}
        {!!n.body && <Text size="sm" className="text-typography-700">{n.body}</Text>}
        <Text size="xs" className="text-typography-500">{[meta, n.createdBy].filter(Boolean).join(' · ')}</Text>
      </VStack>
      {actions}
    </HStack>
  );
  if (onPress)
    return (
      <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`${n.title}${source ? `, ${source}` : ''}`} className="rounded-lg px-2 py-2 -mx-2 data-[hover=true]:bg-secondary-50 data-[focus-visible=true]:bg-secondary-100">
        {content}
      </Pressable>
    );
  // In der Übersicht (mit source) wie die anklickbaren Zeilen, im Kurs/Kreis als eigene Karte.
  if (source) return <VStack className="px-2 py-2 -mx-2">{content}</VStack>;
  return <VStack className="rounded-xl border border-outline-100 bg-background-0 px-3 py-2.5">{content}</VStack>;
}
