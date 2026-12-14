import React from 'react';
import { useRouter } from 'expo-router';
import { ArrowRight, BookOpen, CalendarClock, Globe2, KeyRound, Plus, UsersRound } from 'lucide-react-native';
import { View } from 'react-native';
import { ActionButton } from '../../components/buttons';
import { CourseCard, CourseGrid } from '../../components/CourseCard';
import { Banner, EmptyState, Panel, Screen, SectionHeader } from '../../components/Layout';
import { ErrorState, LoadingList } from '../../components/states';
import { Avatar, AvatarFallbackText } from '../../components/ui/avatar';
import { Heading } from '../../components/ui/heading';
import { HStack } from '../../components/ui/hstack';
import { Icon } from '../../components/ui/icon';
import { Text } from '../../components/ui/text';
import { VStack } from '../../components/ui/vstack';
import { FadeIn } from '../../components/motion';
import { useUser } from '../../auth/session';
import { isPreview } from '../../data/config';
import { useCircles, useCourses } from '../../data/queries';
import type { CourseSummary } from '../../data/types';
import { courseAccent, greeting, roleLabel } from '../../domain/format';
import { canCreateCourse } from '../../domain/rules';
import { brand } from '../../theme';
import { useColumns } from '../../theme/useColumns';

/**
 * Startseite. Schüler: „Weiter lernen“, Kurse des eigenen Kreises, Kurse für alle und Kurse mit
 * Schlüssel, dazu „Kurs beitreten“. Lehrkräfte und Admins: eigene Kurse und „Neuer Kurs“.
 */
export default function HomeScreen() {
  const user = useUser();
  const router = useRouter();
  const courses = useCourses();
  const circles = useCircles();
  const teacher = canCreateCourse(user.role);
  const active = (courses.data?.items ?? []).filter((c) => c.status !== 'Archived');
  const mine = teacher ? active.filter((c) => c.myRole === 'Teacher') : active;
  const latest = mine.find((c) => c.status === 'Published') ?? mine[0];
  const circleName = circles.data?.find((c) => c.id === user.circleId)?.name;

  return (
    <Screen
      title={`${greeting()}, ${user.displayName}`}
      subtitle={roleLabel[user.role]}
      onRefresh={() => courses.refetch()}
      refreshing={courses.isRefetching}
      headerRight={
        <Avatar size="md" className="bg-primary-500">
          <AvatarFallbackText className="text-typography-0">{user.displayName}</AvatarFallbackText>
        </Avatar>
      }
    >
      {isPreview && (
        <Banner tone="neutral" title="Vorschau">
          Diese Version läuft ohne Server. Änderungen bleiben nur auf diesem Gerät.
        </Banner>
      )}
      {!teacher && user.circleStatus === 'None' && (
        <Banner tone="info" title="Wähle deinen Kreis">
          Im Profil kannst du angeben, zu welchem Kreis du gehörst. Danach siehst du die Kurse deines Kreises.
        </Banner>
      )}
      {!teacher && user.circleStatus === 'Pending' && (
        <Banner tone="info" title="Kreis wartet auf Bestätigung">
          {`Sobald eine Lehrkraft dich für ${circleName ?? 'deinen Kreis'} bestätigt, erscheinen hier dessen Kurse.`}
        </Banner>
      )}

      {/* Rollen schließen sich nicht aus: auch Lehrkräfte nehmen selbst an Kursen teil. */}
      <HStack className="gap-3 flex-wrap">
        {teacher && <ActionButton label="Neuer Kurs" icon={Plus} onPress={() => router.push('/kurse/neu')} />}
        <ActionButton label="Kurs beitreten" icon={KeyRound} variant={teacher ? 'secondary' : 'primary'} onPress={() => router.push('/kurse/beitreten')} />
      </HStack>

      {courses.isPending ? (
        <LoadingList rows={2} />
      ) : courses.isError ? (
        <ErrorState error={courses.error} onRetry={() => courses.refetch()} />
      ) : (
        <>
          {latest && <ContinueCard course={latest} teacher={teacher} onPress={() => router.push(`/kurse/${latest.id}`)} />}
          {teacher && (
            <CourseSection
              title="Kurse, die ich leite"
              courses={mine}
              onOpen={(id) => router.push(`/kurse/${id}`)}
              onAll={() => router.push('/kurse')}
              empty={<EmptyState icon={BookOpen} title="Noch keine Kurse" text="Lege deinen ersten Kurs an. Er startet als Entwurf und ist erst nach dem Veröffentlichen sichtbar." />}
            />
          )}
          <StudentSections
            courses={teacher ? active.filter((c) => c.myRole !== 'Teacher') : active}
            circleName={user.circleStatus === 'Confirmed' ? circleName : undefined}
            onOpen={(id) => router.push(`/kurse/${id}`)}
            quiet={teacher}
          />

          <SectionHeader title="Anstehende Fristen" />
          <Panel>
            <HStack className="items-center gap-3">
              <Icon as={CalendarClock} size="lg" className="text-secondary-900" />
              <Text size="sm" className="flex-1 text-typography-500">
                Hier erscheinen Abgaben, Quizze und Prüfungen, sobald Lehrkräfte sie anlegen.
              </Text>
            </HStack>
          </Panel>
        </>
      )}
    </Screen>
  );
}

/** Kopfkarte „Weiter lernen“: immer Marineblau, auch im Dunkelmodus. */
function ContinueCard({ course, teacher, onPress }: { course: CourseSummary; teacher: boolean; onPress: () => void }) {
  return (
    <FadeIn>
      <Panel onPress={onPress} accessibilityLabel={`Weiter: ${course.title}`} className="p-5" style={{ backgroundColor: brand.surface, borderColor: brand.surface }}>
        <HStack className="items-center gap-4">
          <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: courseAccent(course.id), borderWidth: 2, borderColor: brand.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Icon as={BookOpen} size="xl" style={{ color: brand.accent }} />
          </View>
          <VStack className="flex-1 gap-0.5">
            <Text size="xs" bold style={{ color: brand.accent }}>
              {teacher ? 'ZULETZT BEARBEITET' : 'WEITER LERNEN'}
            </Text>
            <Heading size="lg" numberOfLines={2} style={{ color: brand.onSurface }}>
              {course.title}
            </Heading>
            <Text size="sm" numberOfLines={1} style={{ color: brand.muted }}>
              {course.teachers.join(', ')}
            </Text>
          </VStack>
          <Icon as={ArrowRight} size="lg" style={{ color: brand.accent }} />
        </HStack>
      </Panel>
    </FadeIn>
  );
}

function CourseSection({ title, courses, onOpen, onAll, empty }: { title: string; courses: CourseSummary[]; onOpen: (id: string) => void; onAll?: () => void; empty?: React.ReactNode }) {
  const columns = useColumns();
  if (courses.length === 0 && !empty) return null;
  return (
    <>
      <SectionHeader title={title} actionLabel={onAll && courses.length > columns * 2 ? 'Alle anzeigen' : undefined} onAction={onAll} />
      {courses.length === 0 ? (
        empty
      ) : (
        <CourseGrid columns={columns}>
          {courses.slice(0, columns * 2).map((c, i) => (
            <FadeIn key={c.id} index={i} style={{ flex: 1 }}>
              <CourseCard course={c} onPress={() => onOpen(c.id)} />
            </FadeIn>
          ))}
        </CourseGrid>
      )}
    </>
  );
}

/** Schüler: Kurse nach Herkunft getrennt (eigener Kreis, ganze Gemeinschaft, per Schlüssel). */
/** quiet: für Lehrkräfte ohne Leer-Hinweise, weil das Lernen dort Nebensache ist. */
function StudentSections({ courses, circleName, onOpen, quiet }: { courses: CourseSummary[]; circleName?: string; onOpen: (id: string) => void; quiet?: boolean }) {
  const circle = courses.filter((c) => c.audience === 'Circles');
  const community = courses.filter((c) => c.audience === 'Community');
  const enrolled = courses.filter((c) => c.audience === 'Enrolled');
  if (quiet)
    return (
      <>
        <CourseSection title={circleName ? `Mein Kreis: ${circleName}` : 'Mein Kreis'} courses={circle} onOpen={onOpen} />
        <CourseSection title="Für alle" courses={community} onOpen={onOpen} />
        <CourseSection title="Ich nehme teil" courses={enrolled} onOpen={onOpen} />
      </>
    );
  if (courses.length === 0)
    return <EmptyState icon={BookOpen} title="Noch keine Kurse" text="Sobald dein Kreis bestätigt ist, erscheinen hier seine Kurse. Für andere Kurse gib den Kursschlüssel deiner Lehrkraft ein." />;
  return (
    <>
      <CourseSection title={circleName ? `Mein Kreis: ${circleName}` : 'Mein Kreis'} courses={circle} onOpen={onOpen} empty={circleName ? <EmptyHint icon={UsersRound} text="Für deinen Kreis gibt es gerade keine Kurse." /> : undefined} />
      <CourseSection title="Für alle" courses={community} onOpen={onOpen} empty={<EmptyHint icon={Globe2} text="Gerade gibt es keine Kurse für die ganze Gemeinschaft." />} />
      <CourseSection title="Mit Kursschlüssel" courses={enrolled} onOpen={onOpen} />
    </>
  );
}

function EmptyHint({ icon, text }: { icon: typeof BookOpen; text: string }) {
  return (
    <Panel>
      <HStack className="items-center gap-3">
        <Icon as={icon} size="lg" className="text-secondary-900" />
        <Text size="sm" className="flex-1 text-typography-500">{text}</Text>
      </HStack>
    </Panel>
  );
}
