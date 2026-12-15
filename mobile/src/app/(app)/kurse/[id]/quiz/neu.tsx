import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useNotify } from '../../../../../components/feedback';
import { Banner, Screen } from '../../../../../components/Layout';
import { QuizEditor } from '../../../../../components/quiz/QuizEditor';
import { useQuizActions } from '../../../../../data/queries';
import { useCourseCrumbs } from '../../../../../navigation/crumbs';
import { useCourseRoute, useUp } from '../../../../../navigation/courseRoute';

/** Neues Quiz in einem Abschnitt (?abschnitt=ID). */
export default function NewQuizScreen() {
  const { abschnitt } = useLocalSearchParams<{ abschnitt?: string }>();
  const { courseId: id, base } = useCourseRoute();
  const crumbs = useCourseCrumbs({ tail: ['Neues Quiz'] });
  const router = useRouter();
  const actions = useQuizActions(id);
  const notify = useNotify();
  const back = useUp(base);
  return (
    <Screen title="Neues Quiz" onBack={back} breadcrumbs={crumbs}>
      {!abschnitt ? (
        <Banner tone="danger" title="Kein Abschnitt gewählt">Bitte das Quiz über „Quiz hinzufügen“ in einem Abschnitt anlegen.</Banner>
      ) : (
        <QuizEditor
          submitLabel="Quiz anlegen"
          onCancel={back}
          onSubmit={async (input) => {
            const quiz = await actions.create.mutateAsync({ sectionId: abschnitt, input });
            notify('success', 'Quiz angelegt');
            router.replace(`${base}/quiz/${quiz.id}`);
          }}
        />
      )}
    </Screen>
  );
}
