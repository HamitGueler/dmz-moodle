import React from 'react';
import { useRouter } from 'expo-router';
import { CourseForm } from '../../../components/CourseForm';
import { Banner, Screen } from '../../../components/Layout';
import { useCreateCourse } from '../../../data/queries';
import { coursePath } from '../../../domain/paths';
import { useUp } from '../../../navigation/courseRoute';

export default function NewCourseScreen() {
  const router = useRouter();
  const create = useCreateCourse();
  const back = useUp('/kurse');
  return (
    <Screen title="Neuer Kurs" onBack={back} breadcrumbs={[{ label: 'Kurse', href: '/kurse' }, { label: 'Neuer Kurs' }]}>
      <Banner tone="info">Neue Kurse starten als Entwurf. Teilnehmende sehen sie erst nach dem Veröffentlichen.</Banner>
      <CourseForm
        submitLabel="Kurs anlegen"
        onCancel={back}
        onSubmit={async (input) => {
          const course = await create.mutateAsync(input);
          router.replace(coursePath(course));
        }}
      />
    </Screen>
  );
}
