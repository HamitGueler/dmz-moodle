import React from 'react';
import { useRouter } from 'expo-router';
import { ChevronRight, ClipboardCheck, Plus } from 'lucide-react-native';
import { ActionButton } from '../buttons';
import { Tag, type TagTone } from '../badges';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Pressable } from '../ui/pressable';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import type { QuizSummary, Section } from '../../data/types';
import { isOverdue } from '../../domain/rules';
import { dueLabel, plural, scoreLabel } from '../../domain/format';

/** Stand eines Quiz aus Sicht der teilnehmenden Person (für Tag und Screenreader). */
export function quizState(q: QuizSummary, now: Date = new Date()): { label: string; tone: TagTone } {
  const s = q.mySubmission;
  if (s?.resultHidden) return { label: 'Abgegeben, Ergebnis nach der Frist', tone: 'success' };
  if (s?.status === 'Graded' && s.passed != null) return { label: `${s.passed ? 'Bestanden' : 'Nicht bestanden'}: ${scoreLabel(s.score, s.maxScore)}`, tone: s.passed ? 'success' : 'warning' };
  if (s?.status === 'Graded') return { label: `Bewertet: ${scoreLabel(s.score, s.maxScore)}`, tone: 'success' };
  if (s) return { label: 'Abgegeben, wird bewertet', tone: 'success' };
  if (isOverdue(q.dueAt, now)) return { label: 'Frist abgelaufen', tone: 'danger' };
  return { label: q.required ? 'Offen (Pflicht)' : 'Offen', tone: q.required ? 'warning' : 'neutral' };
}

/** Quizze eines Abschnitts: Karte je Quiz; Verwaltende sehen Abgaben und können neue Quizze anlegen. */
export function QuizList({ base, section, manage, editable }: { base: string; section: Section; manage: boolean; editable: boolean }) {
  const router = useRouter();
  const quizzes = section.quizzes ?? [];
  if (quizzes.length === 0 && !editable) return null;
  return (
    <VStack className="gap-2 mt-2">
      {quizzes.map((q) => {
        const state = quizState(q);
        const meta = [plural(q.questionCount, 'Frage', 'Fragen'), dueLabel(q.dueAt)].join(' · ');
        return (
          <Pressable
            key={q.id}
            onPress={() => router.push(`${base}/quiz/${q.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`Quiz ${q.title}, ${meta}, ${manage ? `${q.submissionCount ?? 0} Abgaben` : state.label}`}
            className="min-h-14 px-3 py-3 rounded-xl border border-outline-200 bg-background-0 flex-row items-center gap-3 data-[hover=true]:border-outline-300 data-[focus-visible=true]:border-primary-500"
          >
            <VStack className="w-9 h-9 rounded-lg bg-primary-50 items-center justify-center">
              <Icon as={ClipboardCheck} size="md" className="text-primary-600" />
            </VStack>
            <VStack className="flex-1 gap-1">
              <HStack className="items-center gap-2 flex-wrap">
                <Text bold className="text-typography-900">{q.title}</Text>
                {!q.visible && <Tag label="Ausgeblendet" />}
              </HStack>
              <Text size="sm" className="text-typography-600">{meta}</Text>
              <HStack className="gap-2 flex-wrap">
                {manage ? (
                  <>
                    <Tag label={q.required ? 'Pflicht' : 'Freiwillig'} tone={q.required ? 'accent' : 'neutral'} />
                    <Tag label={plural(q.submissionCount ?? 0, 'Abgabe', 'Abgaben')} />
                    {!!q.awaitingReviewCount && <Tag label={`${q.awaitingReviewCount} zu bewerten`} tone="warning" />}
                  </>
                ) : (
                  <Tag label={state.label} tone={state.tone} />
                )}
              </HStack>
            </VStack>
            <Icon as={ChevronRight} size="md" className="text-typography-400" />
          </Pressable>
        );
      })}
      {editable && (
        <ActionButton
          label="Quiz hinzufügen"
          icon={Plus}
          variant="secondary"
          size="md"
          className="self-start"
          onPress={() => router.push(`${base}/quiz/neu?abschnitt=${section.id}`)}
        />
      )}
    </VStack>
  );
}
