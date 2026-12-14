import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useNotify } from '../../../../../../components/feedback';
import { Screen } from '../../../../../../components/Layout';
import { QuizEditor } from '../../../../../../components/quiz/QuizEditor';
import { ErrorState, LoadingList } from '../../../../../../components/states';
import { useQuiz, useQuizActions } from '../../../../../../data/queries';
import { useCourseCrumbs } from '../../../../../../navigation/crumbs';

export default function EditQuizScreen() {
  const { id, quizId } = useLocalSearchParams<{ id: string; quizId: string }>();
  const router = useRouter();
  const quiz = useQuiz(id, quizId);
  const crumbs = useCourseCrumbs(id, { quizId, tail: ['Bearbeiten'] });
  const actions = useQuizActions(id);
  const notify = useNotify();
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/kurse/${id}/quiz/${quizId}`));
  return (
    <Screen title="Quiz bearbeiten" onBack={back} breadcrumbs={crumbs}>
      {quiz.isPending ? (
        <LoadingList rows={2} />
      ) : quiz.isError ? (
        <ErrorState error={quiz.error} onRetry={() => quiz.refetch()} />
      ) : (
        <QuizEditor
          initial={quiz.data}
          submitLabel="Speichern"
          onCancel={back}
          onSubmit={async (input) => {
            await actions.update.mutateAsync({ quizId, input, version: quiz.data.version });
            notify('success', 'Quiz gespeichert');
            back();
          }}
        />
      )}
    </Screen>
  );
}
