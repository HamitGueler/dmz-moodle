import React from 'react';
import { useRouter } from 'expo-router';
import { ArrowRight, BookOpen, CalendarClock, KeyRound, Plus } from 'lucide-react-native';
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
import { useCourses } from '../../data/queries';
import { courseAccent, greeting, roleLabel } from '../../domain/format';
import { canCreateCourse } from '../../domain/rules';
import { useColumns } from '../../theme/useColumns';

/** Startseite: Begrüßung, „Weiter lernen“, eigene Kurse und (ab Schritt 3) anstehende Fristen. */
export default function HomeScreen() {
  const user = useUser();
  const router = useRouter();
  const columns = useColumns();
  const courses = useCourses();
  const active = courses.data?.items.filter((c) => c.status !== 'Archived') ?? [];
  const latest = active.find((c) => c.status === 'Published') ?? active[0];
  const teacher = canCreateCourse(user.role);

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
          {latest && (
            <FadeIn>
              <Panel onPress={() => router.push(`/kurse/${latest.id}`)} accessibilityLabel={`Weiter: ${latest.title}`} className="bg-primary-500 border-primary-500 p-5">
                <HStack className="items-center gap-4">
                  <View style={{ width: 56, height: 56, borderRadius: 16, backgroundColor: courseAccent(latest.id), borderWidth: 2, borderColor: '#EFDDB3', alignItems: 'center', justifyContent: 'center' }}>
                    <Icon as={BookOpen} size="xl" style={{ color: '#EFDDB3' }} />
                  </View>
                  <VStack className="flex-1 gap-0.5">
                    <Text size="xs" bold style={{ color: '#EFDDB3' }}>
                      {latest.myRole === 'Teacher' ? 'ZULETZT BEARBEITET' : 'WEITER LERNEN'}
                    </Text>
                    <Heading size="lg" numberOfLines={2} style={{ color: '#FFFFFF' }}>
                      {latest.title}
                    </Heading>
                    <Text size="sm" numberOfLines={1} style={{ color: '#CDD5DC' }}>
                      {latest.teachers.join(', ')}
                    </Text>
                  </VStack>
                  <Icon as={ArrowRight} size="lg" style={{ color: '#EFDDB3' }} />
                </HStack>
              </Panel>
            </FadeIn>
          )}

          <SectionHeader title="Meine Kurse" actionLabel={active.length > 0 ? 'Alle anzeigen' : undefined} onAction={() => router.push('/kurse')} />
          {active.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title={teacher ? 'Noch keine Kurse' : 'Noch in keinem Kurs'}
              text={teacher ? 'Lege deinen ersten Kurs an. Er startet als Entwurf und ist erst nach dem Veröffentlichen sichtbar.' : 'Gib den Kursschlüssel ein, den du von deiner Lehrkraft bekommen hast.'}
            />
          ) : (
            <CourseGrid columns={columns}>
              {active.slice(0, columns * 2).map((c, i) => (
                <FadeIn key={c.id} index={i} style={{ flex: 1 }}>
                  <CourseCard course={c} onPress={() => router.push(`/kurse/${c.id}`)} />
                </FadeIn>
              ))}
            </CourseGrid>
          )}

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
