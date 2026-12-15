import React from 'react';
import { useRouter } from 'expo-router';
import { ClipboardCheck } from 'lucide-react-native';
import { Tag } from '../badges';
import { ActionButton } from '../buttons';
import { Panel } from '../Layout';
import { Heading } from '../ui/heading';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Pressable } from '../ui/pressable';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { NoticeItem } from './NoticeList';
import { useAgenda } from '../../data/queries';
import type { Deadline } from '../../data/types';
import { formatDateTime } from '../../domain/format';
import { shortDay } from '../../domain/notices';
import { coursePath } from '../../domain/paths';

const SHOWN = 5;

/**
 * „Hinweise und Fristen“ auf der Übersicht (README, Abschnitt 5): aktive Hinweise aus eigenen Kursen und
 * dem eigenen Kreis, dazu anstehende Quizfristen. Leer: nichts anzeigen (kein Platzhalterkasten).
 */
export function AgendaPanel() {
  const agenda = useAgenda();
  const router = useRouter();
  if (agenda.isPending) return null;
  if (agenda.isError)
    return (
      <Panel className="flex-row items-center gap-3">
        <Text size="sm" className="flex-1 text-error-600">Hinweise und Fristen konnten nicht geladen werden.</Text>
        <ActionButton label="Erneut" size="sm" variant="secondary" onPress={() => void agenda.refetch()} />
      </Panel>
    );
  const { notices, deadlines } = agenda.data;
  if (notices.length === 0 && deadlines.length === 0) return null;
  return (
    <Panel className="gap-3" accessibilityLabel="Hinweise und Fristen">
      <Heading size="sm" accessibilityRole="header">Hinweise und Fristen</Heading>
      <VStack className="gap-1">
        {notices.slice(0, SHOWN).map((n) => (
          <NoticeItem
            key={n.id}
            notice={n}
            source={n.courseTitle ?? (n.circleName ? `Kreis: ${n.circleName}` : undefined)}
            onPress={n.courseId && n.courseTitle ? () => router.push(coursePath({ id: n.courseId!, title: n.courseTitle! })) : undefined}
          />
        ))}
        {deadlines.slice(0, SHOWN).map((d) => (
          <DeadlineRow key={d.quizId} deadline={d} onPress={() => router.push(`${coursePath({ id: d.courseId, title: d.courseTitle })}/quiz/${d.quizId}`)} />
        ))}
      </VStack>
      {(notices.length > SHOWN || deadlines.length > SHOWN) && (
        <Text size="xs" className="text-typography-500">Weitere stehen in den jeweiligen Kursen.</Text>
      )}
    </Panel>
  );
}

function DeadlineRow({ deadline: d, onPress }: { deadline: Deadline; onPress: () => void }) {
  const day = shortDay(d.dueAt);
  const soon = day === 'heute' || day === 'morgen';
  return (
    <Pressable onPress={onPress} accessibilityRole="link" accessibilityLabel={`Quiz ${d.quizTitle}, ${d.courseTitle}, Frist ${formatDateTime(d.dueAt)}`} className="rounded-lg px-2 py-2 -mx-2 data-[hover=true]:bg-secondary-50 data-[focus-visible=true]:bg-secondary-100">
      <HStack className="items-start gap-3">
        <VStack className="w-8 h-8 rounded-lg items-center justify-center bg-tertiary-100">
          <Icon as={ClipboardCheck} size="sm" className="text-secondary-900" />
        </VStack>
        <VStack className="flex-1 min-w-0 gap-0.5">
          <HStack className="items-center gap-2 flex-wrap">
            <Text bold size="sm" className="text-typography-900 shrink">Quiz: {d.quizTitle}</Text>
            {d.required && !d.manage && <Tag label="Pflicht" tone="warning" />}
            {soon && <Tag label={`Frist ${day}`} tone="danger" />}
          </HStack>
          <Text size="xs" numberOfLines={1} className="text-primary-500 font-medium">{d.courseTitle}</Text>
          <Text size="xs" className="text-typography-500">{`Frist: ${formatDateTime(d.dueAt)}${d.manage ? ' · du leitest diesen Kurs' : ''}`}</Text>
        </VStack>
      </HStack>
    </Pressable>
  );
}
