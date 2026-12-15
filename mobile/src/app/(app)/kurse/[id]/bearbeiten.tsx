import React from 'react';
import { CourseForm } from '../../../../components/CourseForm';
import { BannerPicker } from '../../../../components/course/BannerPicker';
import { Screen } from '../../../../components/Layout';
import { ErrorState, LoadingList } from '../../../../components/states';
import { useCourseActions } from '../../../../data/queries';
import { useCourseCrumbs } from '../../../../navigation/crumbs';
import { useCourseRoute, useUp } from '../../../../navigation/courseRoute';

export default function EditCourseScreen() {
  const { course, base } = useCourseRoute();
  const crumbs = useCourseCrumbs({ tail: ['Bearbeiten'] });
  const actions = useCourseActions(course.data);
  const back = useUp(base);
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
