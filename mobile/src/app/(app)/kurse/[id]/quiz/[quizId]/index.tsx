import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { CircleCheckBig, ClipboardList, Pencil, Send, Trash2 } from 'lucide-react-native';
import { ActionButton } from '../../../../../../components/buttons';
import { Tag } from '../../../../../../components/badges';
import { ConfirmDialog, useNotify } from '../../../../../../components/feedback';
import { TextField } from '../../../../../../components/fields';
import { Banner, Panel, Screen } from '../../../../../../components/Layout';
import { ChoiceOption } from '../../../../../../components/quiz/ChoiceOption';
import { QuestionImage } from '../../../../../../components/quiz/media';
import { AnswerDetail, AnswerInput, hasOwnInput, isAnswered, toAnswerInput, toUploads, type Draft } from '../../../../../../components/quiz/QuestionTypes';
import { ErrorState, LoadingList } from '../../../../../../components/states';
import { Heading } from '../../../../../../components/ui/heading';
import { HStack } from '../../../../../../components/ui/hstack';
import { Text } from '../../../../../../components/ui/text';
import { VStack } from '../../../../../../components/ui/vstack';
import { ApiError, errorMessage } from '../../../../../../data/api';
import { useQuiz, useQuizActions } from '../../../../../../data/queries';
import type { Answer, Question, QuizDetail } from '../../../../../../data/types';
import { dueLabel, formatDateTime, plural, questionKindLabel, scoreLabel } from '../../../../../../domain/format';
import { isOverdue } from '../../../../../../domain/rules';
import { limits } from '../../../../../../domain/validation';
import { useCourseCrumbs } from '../../../../../../navigation/crumbs';
import { useCourseRoute, useUp } from '../../../../../../navigation/courseRoute';

type Drafts = Record<string, Draft>;

/**
 * Quiz ansehen und abgeben (README, Abschnitt 5 „Quizze“). Teilnehmende beantworten und geben einmal ab;
 * danach sehen sie Ergebnis und Lösungen. Die Kursleitung sieht die Lösungen, bearbeitet und bewertet.
 */
export default function QuizScreen() {
  const { courseId: id, quizId = '', base, course } = useCourseRoute();
  const quiz = useQuiz(id, quizId);
  const back = useUp(base);
  const q = quiz.data;
  const crumbs = useCourseCrumbs({ quiz: true });
  return (
    <Screen title={q?.title ?? 'Quiz'} onBack={back} breadcrumbs={crumbs} onRefresh={() => quiz.refetch()} refreshing={quiz.isRefetching}>
      {quiz.isPending ? (
        <LoadingList rows={3} />
      ) : quiz.isError ? (
        <ErrorState error={quiz.error} title={quiz.error instanceof ApiError && quiz.error.status === 404 ? 'Quiz nicht gefunden' : 'Laden fehlgeschlagen'} onRetry={() => quiz.refetch()} />
      ) : (
        q && (
          <VStack className="gap-4">
            <QuizHeader quiz={q} />
            {q.canManage ? (
              <ManagerView quiz={q} courseId={id} base={base} canEdit={!!course.data?.permissions.canEditContent} onDeleted={back} />
            ) : q.mySubmission ? (
              <ResultView quiz={q} />
            ) : q.canSubmit ? (
              <AnswerForm quiz={q} courseId={id} />
            ) : (
              <Banner tone="warning" title={isOverdue(q.dueAt) ? 'Frist abgelaufen' : 'Gerade nicht verfügbar'}>
                {isOverdue(q.dueAt) ? 'Die Abgabe ist nicht mehr möglich. Bei Fragen wende dich an deine Lehrkraft.' : 'Dieses Quiz nimmt gerade keine Abgaben an.'}
              </Banner>
            )}
          </VStack>
        )
      )}
    </Screen>
  );
}

function QuizHeader({ quiz }: { quiz: QuizDetail }) {
  return (
    <Panel className="p-4 gap-2">
      <HStack className="gap-2 flex-wrap">
        <Tag label={quiz.required ? 'Pflicht' : 'Freiwillig'} tone={quiz.required ? 'accent' : 'neutral'} />
        <Tag label={dueLabel(quiz.dueAt)} tone={isOverdue(quiz.dueAt) ? 'danger' : 'neutral'} />
        <Tag label={`${plural(quiz.questions.length, 'Frage', 'Fragen')} · ${plural(quiz.maxScore, 'Punkt', 'Punkte')}`} />
        {!quiz.visible && <Tag label="Ausgeblendet" />}
      </HStack>
      {!!quiz.description && <Text className="text-typography-700">{quiz.description}</Text>}
    </Panel>
  );
}

function QuestionCard({ index, question, children }: { index: number; question: Question; children: React.ReactNode }) {
  return (
    <Panel className="p-4 gap-3">
      <VStack className="gap-1">
        <Text size="xs" bold className="text-typography-500 uppercase">
          Frage {index + 1} · {questionKindLabel[question.kind]} · {plural(question.points, 'Punkt', 'Punkte')}
        </Text>
        <Heading size="sm" className="text-typography-900">{question.prompt}</Heading>
        {question.kind === 'MultipleChoice' && <Text size="sm" className="text-typography-500">Mehrere Antworten können richtig sein.</Text>}
      </VStack>
      {!!question.imageUrl && <QuestionImage url={question.imageUrl} label={`Bild zu Frage ${index + 1}`} />}
      {children}
    </Panel>
  );
}

function AnswerForm({ quiz, courseId }: { quiz: QuizDetail; courseId: string }) {
  const actions = useQuizActions(courseId);
  const notify = useNotify();
  const [draft, setDraft] = useState<Drafts>({});
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState<string>();
  const open = quiz.questions.filter((x) => !isAnswered(x, draft[x.id])).length;

  const choose = (question: Question, optionId: string) =>
    setDraft((d) => {
      const current = d[question.id] ?? { optionIds: [], text: '' };
      const optionIds =
        question.kind === 'MultipleChoice'
          ? current.optionIds.includes(optionId)
            ? current.optionIds.filter((x) => x !== optionId)
            : [...current.optionIds, optionId]
          : [optionId];
      return { ...d, [question.id]: { ...current, optionIds } };
    });

  const submit = async () => {
    setError(undefined);
    try {
      await actions.submit.mutateAsync({
        quizId: quiz.id,
        answers: quiz.questions.map((x) => toAnswerInput(x, draft[x.id])),
        files: toUploads(quiz.questions, draft),
      });
      notify('success', 'Erfolgreich abgegeben', 'Deine Antworten sind gespeichert.');
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <VStack className="gap-3">
      {quiz.questions.map((question, i) => (
        <QuestionCard key={question.id} index={i} question={question}>
          {hasOwnInput(question) ? (
            <AnswerInput question={question} index={i} draft={draft[question.id]} onChange={(d) => setDraft((all) => ({ ...all, [question.id]: d }))} />
          ) : question.kind === 'Text' ? (
            <TextField
              label="Deine Antwort"
              multiline
              value={draft[question.id]?.text ?? ''}
              maxLength={limits.answerTextMax}
              onChangeText={(text) => setDraft((d) => ({ ...d, [question.id]: { optionIds: [], text } }))}
            />
          ) : (
            <VStack className="gap-2" accessibilityRole={question.kind === 'MultipleChoice' ? 'list' : 'radiogroup'} accessibilityLabel={`Antworten zu Frage ${i + 1}`}>
              {question.options.map((o) => (
                <ChoiceOption
                  key={o.id}
                  text={o.text}
                  multiple={question.kind === 'MultipleChoice'}
                  selected={draft[question.id]?.optionIds.includes(o.id) ?? false}
                  onPress={() => choose(question, o.id)}
                />
              ))}
            </VStack>
          )}
        </QuestionCard>
      ))}
      {!!error && <Banner tone="danger" title="Nicht abgegeben">{error}</Banner>}
      <HStack className="justify-end">
        <ActionButton label="Abgeben" icon={Send} onPress={() => setConfirm(true)} busy={actions.submit.isPending} />
      </HStack>
      <ConfirmDialog
        isOpen={confirm}
        title="Quiz abgeben?"
        message={
          open > 0
            ? `${plural(open, 'Frage ist', 'Fragen sind')} noch offen. Du kannst nur einmal abgeben; offene Fragen zählen 0 Punkte.`
            : 'Du kannst nur einmal abgeben. Danach siehst du dein Ergebnis und die Lösungen.'
        }
        confirmLabel="Abgeben"
        onConfirm={submit}
        onClose={() => setConfirm(false)}
      />
    </VStack>
  );
}

function answerFor(answers: Answer[], questionId: string) {
  return answers.find((a) => a.questionId === questionId);
}

/** Eigene Abgabe mit Ergebnis und Lösungen. */
function ResultView({ quiz }: { quiz: QuizDetail }) {
  const sub = quiz.mySubmission!;
  const graded = sub.status === 'Graded';
  return (
    <VStack className="gap-3">
      <Banner tone="success" icon={CircleCheckBig} title="Erfolgreich abgegeben">
        {`Abgegeben am ${formatDateTime(sub.submittedAt)}. ${graded ? `Ergebnis: ${scoreLabel(sub.score, sub.maxScore)}.` : `Vorläufig ${scoreLabel(sub.score, sub.maxScore)}; offene Antworten bewertet deine Lehrkraft noch.`}`}
      </Banner>
      {quiz.questions.map((question, i) => (
        <SolvedQuestion key={question.id} index={i} question={question} answer={answerFor(sub.answers, question.id)} />
      ))}
    </VStack>
  );
}

function SolvedQuestion({ index, question, answer }: { index: number; question: Question; answer?: Answer }) {
  const points = answer?.points;
  return (
    <QuestionCard index={index} question={question}>
      {hasOwnInput(question) ? (
        <AnswerDetail question={question} answer={answer} />
      ) : question.kind === 'Text' ? (
        <VStack className="gap-2">
          <Text size="sm" bold className="text-typography-700">Antwort</Text>
          <Text className="text-typography-900">{answer?.text || '(keine Antwort)'}</Text>
          {!!question.sampleAnswer && (
            <>
              <Text size="sm" bold className="text-typography-700">Musterlösung</Text>
              <Text className="text-typography-700">{question.sampleAnswer}</Text>
            </>
          )}
        </VStack>
      ) : (
        <VStack className="gap-2">
          {question.options.map((o) => (
            <ChoiceOption key={o.id} text={o.text} multiple={question.kind === 'MultipleChoice'} selected={answer?.optionIds.includes(o.id) ?? false} correct={o.isCorrect} />
          ))}
        </VStack>
      )}
      {answer && (
        <Tag
          label={points === null || points === undefined ? 'Wird noch bewertet' : `${points} von ${plural(question.points, 'Punkt', 'Punkten')}`}
          tone={points === null || points === undefined ? 'warning' : points === question.points ? 'success' : points === 0 ? 'danger' : 'neutral'}
        />
      )}
    </QuestionCard>
  );
}

/** Sicht der Kursleitung: Lösungen, Abgaben, Bearbeiten und Löschen. */
function ManagerView({ quiz, courseId, base, canEdit, onDeleted }: { quiz: QuizDetail; courseId: string; base: string; canEdit: boolean; onDeleted: () => void }) {
  const router = useRouter();
  const actions = useQuizActions(courseId);
  const notify = useNotify();
  const [confirmDelete, setConfirmDelete] = useState(false);
  return (
    <VStack className="gap-3">
      <Banner tone="info" title="Ansicht der Kursleitung">
        Du siehst die richtigen Antworten. Teilnehmende sehen sie erst nach ihrer Abgabe.
      </Banner>
      <HStack className="gap-2 flex-wrap">
        <ActionButton label="Abgaben und Bewertung" icon={ClipboardList} onPress={() => router.push(`${base}/quiz/${quiz.id}/abgaben`)} />
        {canEdit && <ActionButton label="Bearbeiten" icon={Pencil} variant="secondary" onPress={() => router.push(`${base}/quiz/${quiz.id}/bearbeiten`)} />}
        {canEdit && <ActionButton label="Löschen" icon={Trash2} variant="secondary" onPress={() => setConfirmDelete(true)} />}
      </HStack>
      {quiz.questions.map((question, i) => (
        <QuestionCard key={question.id} index={i} question={question}>
          {hasOwnInput(question) ? (
            <AnswerDetail question={question} />
          ) : question.kind === 'Text' ? (
            <Text className="text-typography-700">{question.sampleAnswer ? `Musterlösung: ${question.sampleAnswer}` : 'Freitext, wird von dir bewertet.'}</Text>
          ) : (
            <VStack className="gap-2">
              {question.options.map((o) => (
                <ChoiceOption key={o.id} text={o.text} multiple={question.kind === 'MultipleChoice'} selected={!!o.isCorrect} correct={o.isCorrect} />
              ))}
            </VStack>
          )}
        </QuestionCard>
      ))}
      <ConfirmDialog
        isOpen={confirmDelete}
        title="Quiz löschen?"
        message={`„${quiz.title}“ wird mit allen Abgaben gelöscht. Das lässt sich nicht rückgängig machen.`}
        confirmLabel="Löschen"
        destructive
        onConfirm={async () => {
          try {
            await actions.remove.mutateAsync(quiz.id);
            notify('success', 'Quiz gelöscht');
            onDeleted();
          } catch (e) {
            notify('error', 'Nicht gelöscht', errorMessage(e));
          }
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </VStack>
  );
}
