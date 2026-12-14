import React, { useDeferredValue, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { BookOpen, KeyRound, Plus, SearchX } from 'lucide-react-native';
import { ActionButton } from '../../../components/buttons';
import { Chips, Segmented } from '../../../components/Chips';
import { SearchField } from '../../../components/fields';
import { CourseCard, CourseGrid } from '../../../components/CourseCard';
import { EmptyState, Screen } from '../../../components/Layout';
import { ErrorState, LoadingList } from '../../../components/states';
import { FadeIn } from '../../../components/motion';
import { HStack } from '../../../components/ui/hstack';
import { Text } from '../../../components/ui/text';
import { useUser } from '../../../auth/session';
import { useCourses } from '../../../data/queries';
import type { CourseStatus } from '../../../data/types';
import { plural } from '../../../domain/format';
import { canCreateCourse } from '../../../domain/rules';
import { type CourseGroup, courseGroupLabel, groupCourses } from '../../../domain/courseGroups';
import { useColumns } from '../../../theme/useColumns';
import { useIsWide } from '../../../theme/useLayout';

type Filter = 'all' | CourseStatus;
type View = CourseGroup | 'alle';
const isView = (v: unknown): v is View => v === 'leite' || v === 'kreis' || v === 'weitere' || v === 'alle';

/**
 * Kursübersicht: Reiter „Ich leite“ (Lehrkräfte), „Mein Kreis“ und „Weitere Kurse“ (README, Abschnitt 3
 * „Navigation“), dazu Suche und Statusfilter. Der Reiter steht in der Adresse (/kurse?ansicht=kreis),
 * damit Zurück, Neuladen und Links ihn behalten. Admins haben zusätzlich „Alle Kurse“.
 */
export default function CoursesScreen() {
  const user = useUser();
  const router = useRouter();
  const columns = useColumns();
  const wide = useIsWide();
  const teacher = canCreateCourse(user.role);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const params = useLocalSearchParams<{ ansicht?: string }>();
  const admin = user.role === 'Admin';
  const view: View = isView(params.ansicht) ? params.ansicht : admin ? 'alle' : teacher ? 'leite' : 'kreis';
  const deferredSearch = useDeferredValue(search.trim());
  const courses = useCourses({ search: deferredSearch || undefined, status: filter === 'all' ? undefined : filter, scope: view === 'alle' ? 'all' : 'mine' });
  const all = courses.data?.items ?? [];
  const groups = groupCourses(all, user);
  const items = view === 'alle' ? all : groups[view];
  const filtered = deferredSearch !== '' || filter !== 'all';
  // Schüler·innen sehen immer „Mein Kreis“ und „Weitere Kurse“. Lehrkräfte und Admins lernen nur manchmal
  // selbst mit: dort erscheinen diese beiden Reiter erst, wenn sie Kurse enthalten (keine leeren „(0)“-Reiter).
  // Admins sehen „Ich leite“ ebenfalls nur, wenn sie selbst Kurse leiten; ihr Standard ist „Alle Kurse“.
  const learnerTab = (g: 'kreis' | 'weitere') => !teacher || groups[g].length > 0 || view === g;
  const leiteTab = teacher && (!admin || groups.leite.length > 0 || view === 'leite');
  const views: { value: View; label: string }[] = [
    ...(leiteTab ? [{ value: 'leite' as const, label: `${courseGroupLabel.leite} (${groups.leite.length})` }] : []),
    ...(learnerTab('kreis') ? [{ value: 'kreis' as const, label: `${courseGroupLabel.kreis} (${groups.kreis.length})` }] : []),
    ...(learnerTab('weitere') ? [{ value: 'weitere' as const, label: `${courseGroupLabel.weitere} (${groups.weitere.length})` }] : []),
    ...(admin ? [{ value: 'alle' as const, label: 'Alle Kurse' }] : []),
  ];

  const filters: { value: Filter; label: string }[] = teacher
    ? [{ value: 'all', label: 'Alle' }, { value: 'Published', label: 'Veröffentlicht' }, { value: 'Draft', label: 'Entwürfe' }, { value: 'Archived', label: 'Archiv' }]
    : [{ value: 'all', label: 'Alle' }, { value: 'Published', label: 'Aktuell' }, { value: 'Archived', label: 'Archiv' }];

  return (
    <Screen
      title="Kurse"
      subtitle={courses.data ? plural(courses.data.total, 'Kurs', 'Kurse') : undefined}
      onRefresh={() => courses.refetch()}
      refreshing={courses.isRefetching}
      headerRight={
        <HStack className="gap-2">
          {/* Auch Lehrkräfte können selbst teilnehmen; am Handy nur ein Knopf, Beitreten steht auf der Startseite. */}
          {(wide || !teacher) && <ActionButton label={wide ? 'Kurs beitreten' : 'Beitreten'} icon={KeyRound} variant={teacher ? 'secondary' : 'primary'} onPress={() => router.push('/kurse/beitreten')} />}
          {teacher && <ActionButton label={wide ? 'Neuer Kurs' : 'Neu'} icon={Plus} onPress={() => router.push('/kurse/neu')} />}
        </HStack>
      }
    >
      <HStack className="gap-3 items-center flex-wrap">
        <SearchField className="flex-1 min-w-[240px]" value={search} onChangeText={setSearch} placeholder="Kurse durchsuchen" accessibilityLabel="Kurse durchsuchen" />
      </HStack>
      {/* Nur ein Reiter: keine Reiterleiste (ein einzelner Reiter wirkt wie ein Fehler). */}
      {views.length > 1 && <Segmented options={views} value={view} onChange={(v) => router.setParams({ ansicht: v })} />}
      <Chips label="Status filtern" options={filters} value={filter} onChange={setFilter} />

      {courses.isPending ? (
        <LoadingList rows={3} />
      ) : courses.isError ? (
        <ErrorState error={courses.error} onRetry={() => courses.refetch()} />
      ) : items.length === 0 ? (
        filtered ? (
          <EmptyState icon={SearchX} title="Keine Treffer" text="Passe Suche oder Filter an." />
        ) : view === 'kreis' ? (
          <EmptyState
            icon={BookOpen}
            title={user.circleStatus === 'Confirmed' ? 'Keine Kurse in deinem Kreis' : user.circleStatus === 'Pending' ? 'Kreis wartet auf Bestätigung' : 'Noch kein Kreis'}
            text={
              user.circleStatus === 'Confirmed'
                ? 'Sobald eine Lehrkraft einen Kurs für deinen Kreis veröffentlicht, erscheint er hier.'
                : user.circleStatus === 'Pending'
                  ? 'Sobald eine Lehrkraft dich bestätigt, erscheinen hier die Kurse deines Kreises.'
                  : 'Eine Lehrkraft ordnet dich deinem Kreis zu. Für andere Kurse brauchst du den Kursschlüssel.'
            }
          />
        ) : view === 'weitere' ? (
          <EmptyState
            icon={KeyRound}
            title="Keine weiteren Kurse"
            text="Hier stehen Kurse, denen du mit einem Kursschlüssel beigetreten bist."
            action={<ActionButton label="Kurs beitreten" icon={KeyRound} onPress={() => router.push('/kurse/beitreten')} />}
          />
        ) : (
          <EmptyState
            icon={BookOpen}
            title={teacher ? 'Noch keine Kurse' : 'Noch in keinem Kurs'}
            text={teacher ? 'Lege deinen ersten Kurs an.' : 'Tritt mit dem Kursschlüssel deiner Lehrkraft bei.'}
            action={
              teacher ? (
                <ActionButton label="Ersten Kurs anlegen" icon={Plus} onPress={() => router.push('/kurse/neu')} />
              ) : (
                <ActionButton label="Kurs beitreten" icon={KeyRound} onPress={() => router.push('/kurse/beitreten')} />
              )
            }
          />
        )
      ) : (
        <CourseGrid columns={columns}>
          {items.map((c, i) => (
            <FadeIn key={c.id} index={i} style={{ flex: 1 }}>
              <CourseCard course={c} />
            </FadeIn>
          ))}
        </CourseGrid>
      )}
      {courses.data && courses.data.total > items.length && (
        <Text size="sm" className="text-center text-typography-500">
          Es werden die ersten {items.length} von {courses.data.total} Kursen angezeigt. Nutze die Suche, um weitere zu finden.
        </Text>
      )}
    </Screen>
  );
}
