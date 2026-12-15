import React, { useDeferredValue, useState } from 'react';
import { Link, useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowRight, BookOpen, KeyRound, LayoutGrid, List, Plus, SearchX } from 'lucide-react-native';
import { View } from 'react-native';
import { ActionButton } from '../../../components/buttons';
import { Chips, Segmented } from '../../../components/Chips';
import { SearchField } from '../../../components/fields';
import { CourseCard, CourseGrid, CourseList, CourseRow } from '../../../components/CourseCard';
import { Banner, EmptyState, Screen } from '../../../components/Layout';
import { ErrorState, LoadingList } from '../../../components/states';
import { FadeIn } from '../../../components/motion';
import { Heading } from '../../../components/ui/heading';
import { HStack } from '../../../components/ui/hstack';
import { Icon } from '../../../components/ui/icon';
import { Pressable } from '../../../components/ui/pressable';
import { Text } from '../../../components/ui/text';
import { VStack } from '../../../components/ui/vstack';
import { useUser } from '../../../auth/session';
import { isPreview } from '../../../data/config';
import { useCourseLayout } from '../../../data/preferences';
import { useCircles, useCourses } from '../../../data/queries';
import type { CourseStatus, CourseSummary } from '../../../data/types';
import { bannerColor, greeting, plural } from '../../../domain/format';
import { coursePath } from '../../../domain/paths';
import { canCreateCourse } from '../../../domain/rules';
import { type CourseGroup, courseGroupLabel, groupCourses } from '../../../domain/courseGroups';
import { brand } from '../../../theme';
import { useColumns } from '../../../theme/useColumns';
import { AgendaPanel } from '../../../components/notices/AgendaPanel';
import { useIsWide } from '../../../theme/useLayout';

type Filter = 'all' | CourseStatus;
type Tab = CourseGroup | 'alle';
const isTab = (v: unknown): v is Tab => v === 'leite' || v === 'kreis' || v === 'weitere' || v === 'alle';

/**
 * Startseite und Kursübersicht in einem (README, Abschnitt 3 „Navigation“): Begrüßung, „Weiter lernen“,
 * dann die Reiter „Ich leite“ (Lehrkräfte, Admins), „Mein Kreis“, „Weitere Kurse“ und für Admins
 * „Alle Kurse“, mit Suche, Statusfilter und Umschalter Kacheln/Liste. Der Reiter steht in der Adresse
 * (/kurse?ansicht=kreis), damit Zurück, Neuladen und Links ihn behalten.
 */
export default function CoursesScreen() {
  const user = useUser();
  const router = useRouter();
  const columns = useColumns();
  const wide = useIsWide();
  const [layoutMode, setLayoutMode] = useCourseLayout();
  const teacher = canCreateCourse(user.role);
  const admin = user.role === 'Admin';
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const params = useLocalSearchParams<{ ansicht?: string }>();
  const view: Tab = isTab(params.ansicht) ? params.ansicht : admin ? 'alle' : teacher ? 'leite' : 'kreis';
  const deferredSearch = useDeferredValue(search.trim());
  const courses = useCourses({ search: deferredSearch || undefined, status: filter === 'all' ? undefined : filter, scope: view === 'alle' ? 'all' : 'mine' });
  // Reiterzahlen und „Weiter lernen“ immer aus den eigenen, ungefilterten Kursen.
  const mine = useCourses();
  const circles = useCircles();
  const all = courses.data?.items ?? [];
  const groups = groupCourses(all, user);
  const counts = groupCourses((mine.data?.items ?? []).filter((c) => c.status !== 'Archived'), user);
  const items = view === 'alle' ? all : groups[view];
  const filtered = deferredSearch !== '' || filter !== 'all';
  const circleName = circles.data?.find((c) => c.id === user.circleId)?.name;

  // Alle Rollen sehen „Mein Kreis“ und „Weitere Kurse“ (auch Lehrkräfte lernen selbst mit);
  // Lehrkräfte und Admins zusätzlich „Ich leite“, Admins „Alle Kurse“.
  const views: { value: Tab; label: string }[] = [
    ...(admin ? [{ value: 'alle' as const, label: 'Alle Kurse' }] : []),
    ...(teacher ? [{ value: 'leite' as const, label: `${courseGroupLabel.leite} (${counts.leite.length})` }] : []),
    { value: 'kreis', label: `${courseGroupLabel.kreis} (${counts.kreis.length})` },
    { value: 'weitere', label: `${courseGroupLabel.weitere} (${counts.weitere.length})` },
  ];
  const filters: { value: Filter; label: string }[] = teacher
    ? [{ value: 'all', label: 'Alle' }, { value: 'Published', label: 'Veröffentlicht' }, { value: 'Draft', label: 'Entwürfe' }, { value: 'Archived', label: 'Archiv' }]
    : [{ value: 'all', label: 'Alle' }, { value: 'Published', label: 'Aktuell' }, { value: 'Archived', label: 'Archiv' }];

  const ownActive = (mine.data?.items ?? []).filter((c) => c.status === 'Published');
  const latest = (teacher ? ownActive.find((c) => c.myRole === 'Teacher') : undefined) ?? ownActive.find((c) => c.myRole !== 'Teacher');

  return (
    <Screen
      title="Kurse"
      subtitle={`${greeting()}, ${user.displayName}`}
      onRefresh={() => (courses.refetch(), mine.refetch())}
      refreshing={courses.isRefetching}
      headerRight={
        <HStack className="gap-2">
          {(wide || !teacher) && <ActionButton label="Kurs beitreten" icon={KeyRound} variant={teacher ? 'secondary' : 'primary'} size="md" onPress={() => router.push('/kurse/beitreten')} />}
          {teacher && <ActionButton label="Neuer Kurs" icon={Plus} size="md" onPress={() => router.push('/kurse/neu')} />}
        </HStack>
      }
    >
      {isPreview && (
        <Banner tone="neutral" title="Vorschau">
          Diese Version läuft ohne Server. Änderungen bleiben nur auf diesem Gerät.
        </Banner>
      )}
      {!teacher && user.circleStatus === 'None' && (
        <Banner tone="info" title="Noch kein Kreis">
          Eine Lehrkraft ordnet dich deinem Kreis zu. Danach siehst du hier die Kurse deines Kreises.
        </Banner>
      )}
      {!teacher && user.circleStatus === 'Pending' && (
        <Banner tone="info" title="Kreis wartet auf Bestätigung">
          {`Sobald eine Lehrkraft dich für ${circleName ?? 'deinen Kreis'} bestätigt, erscheinen hier dessen Kurse.`}
        </Banner>
      )}
      {latest && !filtered && <ContinueCard course={latest} teacher={teacher && latest.myRole === 'Teacher'} />}
      {!filtered && <AgendaPanel />}

      <Segmented options={views} value={view} onChange={(v) => router.setParams({ ansicht: v })} />
      <SearchField value={search} onChangeText={setSearch} placeholder="Kurse durchsuchen" accessibilityLabel="Kurse durchsuchen" />
      <HStack className="gap-3 items-center">
        <VStack className="flex-1 min-w-0">
          <Chips label="Status filtern" options={filters} value={filter} onChange={setFilter} />
        </VStack>
        <LayoutToggle value={layoutMode} onChange={setLayoutMode} wide={wide} />
      </HStack>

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
                  : teacher
                    ? 'Du bist keinem Kreis zugeordnet. Kreise ordnest du unter Verwaltung › Kreise zu.'
                    : 'Eine Lehrkraft ordnet dich deinem Kreis zu. Für andere Kurse brauchst du den Kursschlüssel.'
            }
          />
        ) : view === 'weitere' ? (
          <EmptyState
            icon={KeyRound}
            title="Keine weiteren Kurse"
            text="Hier stehen Kurse, denen du mit einem Kursschlüssel beigetreten bist."
            action={<ActionButton label="Kurs beitreten" icon={KeyRound} variant={teacher ? 'secondary' : 'primary'} onPress={() => router.push('/kurse/beitreten')} />}
          />
        ) : (
          <EmptyState
            icon={BookOpen}
            title="Noch keine Kurse"
            text={view === 'leite' ? 'Lege deinen ersten Kurs an. Er startet als Entwurf und ist erst nach dem Veröffentlichen sichtbar.' : 'Es gibt noch keine Kurse.'}
            action={teacher ? <ActionButton label="Ersten Kurs anlegen" icon={Plus} onPress={() => router.push('/kurse/neu')} /> : undefined}
          />
        )
      ) : layoutMode === 'liste' ? (
        <CourseList>{items.map((c) => <CourseRow key={c.id} course={c} wide={wide} />)}</CourseList>
      ) : (
        <CourseGrid columns={columns}>
          {items.map((c, i) => (
            <FadeIn key={c.id} index={i} style={{ flex: 1 }}>
              <CourseCard course={c} />
            </FadeIn>
          ))}
        </CourseGrid>
      )}
      {courses.data && courses.data.total > all.length && (
        <Text size="sm" className="text-center text-typography-500">
          Es werden die ersten {all.length} von {courses.data.total} Kursen angezeigt. Nutze die Suche, um weitere zu finden.
        </Text>
      )}
      {courses.data && items.length > 0 && <Text size="xs" className="text-typography-400">{plural(items.length, 'Kurs', 'Kurse')}</Text>}
    </Screen>
  );
}

/** Umschalter Kacheln/Liste; die Wahl bleibt auf dem Gerät gespeichert. */
function LayoutToggle({ value, onChange, wide }: { value: 'kacheln' | 'liste'; onChange: (v: 'kacheln' | 'liste') => void; wide: boolean }) {
  const options = [
    { value: 'kacheln' as const, label: 'Als Kacheln anzeigen', icon: LayoutGrid },
    { value: 'liste' as const, label: 'Als Liste anzeigen', icon: List },
  ];
  return (
    <HStack className="p-0.5 rounded-lg border border-outline-200 bg-background-0 gap-0.5" accessibilityRole="radiogroup" accessibilityLabel="Ansicht">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: active, selected: active }}
            aria-checked={active}
            accessibilityLabel={o.label}
            className={`${wide ? 'w-9 h-9' : 'w-12 h-12'} items-center justify-center rounded-md ${active ? 'bg-tertiary-200' : 'data-[hover=true]:bg-secondary-100'} data-[focus-visible=true]:border-2 data-[focus-visible=true]:border-primary-500`}
          >
            <Icon as={o.icon} size="sm" className={active ? 'text-primary-500' : 'text-typography-500'} />
          </Pressable>
        );
      })}
    </HStack>
  );
}

/** Kopfkarte „Weiter lernen“ bzw. „Zuletzt bearbeitet“: immer Marineblau, auch im Dunkelmodus. */
function ContinueCard({ course, teacher }: { course: CourseSummary; teacher: boolean }) {
  return (
    <FadeIn>
      <Link href={coursePath(course)} asChild>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${teacher ? 'Zuletzt bearbeitet' : 'Weiter lernen'}: ${course.title}`}
          className="rounded-xl px-4 py-3 data-[focus-visible=true]:border-2 data-[focus-visible=true]:border-tertiary-300"
          style={{ backgroundColor: brand.surface }}
        >
          <HStack className="items-center gap-3">
            <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: bannerColor(course), borderWidth: 2, borderColor: brand.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Icon as={BookOpen} size="md" style={{ color: brand.accent }} />
            </View>
            <VStack className="flex-1 min-w-0">
              <Text size="2xs" bold style={{ color: brand.accent }}>{teacher ? 'ZULETZT BEARBEITET' : 'WEITER LERNEN'}</Text>
              <Heading size="sm" numberOfLines={1} style={{ color: brand.onSurface }}>{course.title}</Heading>
              <Text size="xs" numberOfLines={1} style={{ color: brand.muted }}>{course.teachers.join(', ')}</Text>
            </VStack>
            <Icon as={ArrowRight} size="md" style={{ color: brand.accent }} />
          </HStack>
        </Pressable>
      </Link>
    </FadeIn>
  );
}
