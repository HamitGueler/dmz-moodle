import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp, Inbox } from 'lucide-react-native';
import { ActionButton } from '../../../../../../components/buttons';
import { Tag } from '../../../../../../components/badges';
import { useNotify } from '../../../../../../components/feedback';
import { TextField } from '../../../../../../components/fields';
import { Banner, EmptyState, Panel, Screen } from '../../../../../../components/Layout';
import { AnswerDetail, hasOwnInput } from '../../../../../../components/quiz/QuestionTypes';
import { isManualKind } from '../../../../../../domain/scoring';
import { ChoiceOption } from '../../../../../../components/quiz/ChoiceOption';
import { ErrorState, LoadingList } from '../../../../../../components/states';
import { HStack } from '../../../../../../components/ui/hstack';
import { Icon } from '../../../../../../components/ui/icon';
import { Pressable } from '../../../../../../components/ui/pressable';
import { Text } from '../../../../../../components/ui/text';
import { VStack } from '../../../../../../components/ui/vstack';
import { errorMessage } from '../../../../../../data/api';
import { useQuiz, useQuizActions, useQuizSubmissions } from '../../../../../../data/queries';
import type { QuizDetail, Submission } from '../../../../../../data/types';
import { formatDateTime, plural, scoreLabel } from '../../../../../../domain/format';
import { groupSubmissions, type SubmissionGroup } from '../../../../../../domain/submissionGroups';
import { useCourseCrumbs } from '../../../../../../navigation/crumbs';
import { useCourseRoute, useUp } from '../../../../../../navigation/courseRoute';

/** Abgaben eines Quiz: Übersicht und Bewertung der Textaufgaben durch die Kursleitung. */
export default function SubmissionsScreen() {
  const { courseId: id, quizId = '', base } = useCourseRoute();
  const quiz = useQuiz(id, quizId);
  const subs = useQuizSubmissions(id, quizId);
  const crumbs = useCourseCrumbs({ quiz: true, tail: ['Abgaben'] });
  const back = useUp(`${base}/quiz/${quizId}`);
  const awaiting = subs.data?.filter((s) => s.status === 'AwaitingReview').length ?? 0;
  return (
    <Screen title={quiz.data ? `Abgaben: ${quiz.data.title}` : 'Abgaben'} onBack={back} breadcrumbs={crumbs} onRefresh={() => subs.refetch()} refreshing={subs.isRefetching}>
      {quiz.isPending || subs.isPending ? (
        <LoadingList rows={3} />
      ) : quiz.isError || subs.isError ? (
        <ErrorState error={quiz.error ?? subs.error} onRetry={() => (quiz.refetch(), subs.refetch())} />
      ) : subs.data.length === 0 ? (
        <EmptyState icon={Inbox} title="Noch keine Abgaben" text="Sobald Teilnehmende das Quiz abgeben, erscheinen sie hier." />
      ) : (
        <VStack className="gap-3">
          <Text className="text-typography-600">
            {plural(subs.data.length, 'Abgabe', 'Abgaben')}
            {awaiting > 0 ? `, davon ${awaiting} zu bewerten` : ', alle bewertet'}
          </Text>
          <SubmissionGroups quiz={quiz.data} submissions={subs.data} courseId={id} />
        </VStack>
      )}
    </Screen>
  );
}

/** Abgaben nach Kreis (HG, 14.12.2026). Nur ein Kreis: flache Liste ohne Gruppenkopf. */
function SubmissionGroups({ quiz, submissions, courseId }: { quiz: QuizDetail; submissions: Submission[]; courseId: string }) {
  const groups = groupSubmissions(submissions);
  if (groups.length <= 1) {
    return (
      <VStack className="gap-2">
        {submissions.map((s) => (
          <SubmissionCard key={s.id} quiz={quiz} submission={s} courseId={courseId} />
        ))}
      </VStack>
    );
  }
  const anyAwaiting = groups.some((g) => g.awaiting > 0);
  return (
    <VStack className="gap-4">
      {groups.map((g, i) => (
        <CircleGroup key={g.key} group={g} quiz={quiz} courseId={courseId} initiallyOpen={anyAwaiting ? g.awaiting > 0 : i === 0} />
      ))}
    </VStack>
  );
}

function CircleGroup({ group: g, quiz, courseId, initiallyOpen }: { group: SubmissionGroup<Submission>; quiz: QuizDetail; courseId: string; initiallyOpen: boolean }) {
  const [open, setOpen] = useState(initiallyOpen);
  const counts = `${plural(g.items.length, 'Abgabe', 'Abgaben')}${g.awaiting > 0 ? `, ${g.awaiting} zu bewerten` : ''}`;
  return (
    <VStack className="gap-2">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${g.label}, ${counts}, ${open ? 'zuklappen' : 'aufklappen'}`}
        className="min-h-12 flex-row items-center gap-2 rounded-lg px-2 data-[hover=true]:bg-background-50"
      >
        <Icon as={open ? ChevronDown : ChevronRight} size="sm" className="text-typography-500" />
        <VStack className="flex-1">
          <Text bold className="text-typography-900">{g.label}</Text>
          <Text size="sm" className="text-typography-500">{plural(g.items.length, 'Abgabe', 'Abgaben')}</Text>
        </VStack>
        {g.awaiting > 0 && <Tag label={`${g.awaiting} zu bewerten`} tone="warning" />}
      </Pressable>
      {open && (
        <VStack className="gap-2">
          {g.items.map((s) => (
            <SubmissionCard key={s.id} quiz={quiz} submission={s} courseId={courseId} />
          ))}
        </VStack>
      )}
    </VStack>
  );
}

function SubmissionCard({ quiz, submission: s, courseId }: { quiz: QuizDetail; submission: Submission; courseId: string }) {
  const [open, setOpen] = useState(s.status === 'AwaitingReview');
  const [points, setPoints] = useState<Record<string, string>>(() =>
    Object.fromEntries(s.answers.filter((a) => a.points !== null).map((a) => [a.questionId, String(a.points)])),
  );
  const [error, setError] = useState<string>();
  const actions = useQuizActions(courseId);
  const notify = useNotify();
  const textQuestions = quiz.questions.filter((q) => isManualKind(q.kind));
  const hasAnswer = (questionId: string) => {
    const a = s.answers.find((x) => x.questionId === questionId);
    return !!(a?.text || a?.fileName);
  };

  const save = async () => {
    setError(undefined);
    const grades = [];
    for (const q of textQuestions) {
      const raw = points[q.id];
      if (raw === undefined || raw === '') continue;
      const value = Number(raw);
      if (!Number.isInteger(value) || value < 0 || value > q.points) {
        setError(`„${q.prompt.slice(0, 40)}“: 0 bis ${q.points} Punkte.`);
        return;
      }
      grades.push({ questionId: q.id, points: value });
    }
    try {
      await actions.grade.mutateAsync({ quizId: quiz.id, submissionId: s.id, grades });
      notify('success', 'Bewertung gespeichert');
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <Panel className="p-0 overflow-hidden">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${s.displayName}, Versuch ${s.attempt}, ${scoreLabel(s.score, s.maxScore)}, ${s.status === 'Graded' ? 'bewertet' : 'zu bewerten'}`}
        className="min-h-14 px-4 py-3 flex-row items-center gap-3 data-[hover=true]:bg-background-50"
      >
        <VStack className="flex-1 gap-1">
          <Text bold className="text-typography-900">{quiz.maxAttempts > 1 ? `${s.displayName} · Versuch ${s.attempt}` : s.displayName}</Text>
          <Text size="sm" className="text-typography-500">Abgegeben am {formatDateTime(s.submittedAt)}</Text>
        </VStack>
        <VStack className="items-end gap-1">
          <Text bold className="text-typography-900">{s.score}/{s.maxScore}</Text>
          <Tag label={s.status === 'Graded' ? 'Bewertet' : 'Zu bewerten'} tone={s.status === 'Graded' ? 'success' : 'warning'} />
        </VStack>
        <Icon as={open ? ChevronUp : ChevronDown} size="md" className="text-typography-400" />
      </Pressable>
      {open && (
        <VStack className="gap-4 p-4 border-t border-outline-100">
          {quiz.questions.map((q, i) => {
            const a = s.answers.find((x) => x.questionId === q.id);
            return (
              <VStack key={q.id} className="gap-2">
                <Text size="sm" bold className="text-typography-900">
                  {i + 1}. {q.prompt}
                </Text>
                {isManualKind(q.kind) ? (
                  <>
                    {q.kind !== 'Text' && <AnswerDetail question={{ ...q, sampleAnswer: null }} answer={a} />}
                    {q.kind === 'Text' && <Text className="text-typography-800 bg-background-50 rounded-lg p-3">{a?.text || '(keine Antwort)'}</Text>}
                    {!!q.sampleAnswer && <Text size="sm" className="text-typography-500">Musterlösung: {q.sampleAnswer}</Text>}
                    {a?.text || a?.fileName ? (
                      <HStack className="w-40">
                        <TextField
                          label={`Punkte für ${s.displayName}, Frage ${i + 1} (max. ${q.points})`}
                          value={points[q.id] ?? ''}
                          onChangeText={(v) => setPoints((p) => ({ ...p, [q.id]: v.replace(/[^0-9]/g, '') }))}
                          keyboardType="number-pad"
                          maxLength={3}
                          placeholder={`0–${q.points}`}
                        />
                      </HStack>
                    ) : (
                      <Tag label="0 Punkte (leer)" tone="danger" />
                    )}
                  </>
                ) : hasOwnInput(q) ? (
                  <>
                    <AnswerDetail question={q} answer={a} />
                    <Text size="sm" className="text-typography-500">Automatisch bewertet: {a?.points ?? 0} von {q.points}</Text>
                  </>
                ) : (
                  <>
                    {q.options.map((o) => (
                      <ChoiceOption key={o.id} text={o.text} multiple={q.kind === 'MultipleChoice'} selected={a?.optionIds.includes(o.id) ?? false} correct={o.isCorrect} />
                    ))}
                    <Text size="sm" className="text-typography-500">Automatisch bewertet: {a?.points ?? 0} von {q.points}</Text>
                  </>
                )}
              </VStack>
            );
          })}
          {!!error && <Banner tone="danger">{error}</Banner>}
          {textQuestions.some((q) => hasAnswer(q.id)) && (
            <ActionButton label="Bewertung speichern" onPress={save} busy={actions.grade.isPending} className="self-end" />
          )}
        </VStack>
      )}
    </Panel>
  );
}
