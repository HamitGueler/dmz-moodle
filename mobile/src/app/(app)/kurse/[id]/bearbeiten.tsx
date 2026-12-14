import React from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { CourseForm } from '../../../../components/CourseForm';
import { BannerPicker } from '../../../../components/course/BannerPicker';
import { Screen } from '../../../../components/Layout';
import { ErrorState, LoadingList } from '../../../../components/states';
import { useCourse, useCourseActions } from '../../../../data/queries';
import { useCourseCrumbs } from '../../../../navigation/crumbs';

export default function EditCourseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const crumbs = useCourseCrumbs(id, { tail: ['Bearbeiten'] });
  const router = useRouter();
  const course = useCourse(id);
  const actions = useCourseActions(course.data);
  const back = () => (router.canGoBack() ? router.back() : router.replace(`/kurse/${id}`));
  return (
    <Screen title="Kurs bearbeiten" onBack={back} breadcrumbs={crumbs}>
      {course.isPending ? (
        <LoadingList rows={1} />
      ) : course.isError ? (
        <ErrorState error={course.error} onRetry={() => course.refetch()} />
      ) : (
        <>
        <CourseForm
          initial={{ title: course.data.title, description: course.data.description, audience: course.data.audience, circleIds: course.data.circles.map((c) => c.id) }}
          submitLabel="Speichern"
          onCancel={back}
          onSubmit={async (input) => {
            await actions.update.mutateAsync(input);
            back();
          }}
        />
        {course.data.permissions.canEditContent && <BannerPicker course={course.data} actions={actions} />}
        </>
      )}
    </Screen>
  );
}
