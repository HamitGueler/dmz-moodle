import React, { useDeferredValue, useState } from 'react';
import { useRouter } from 'expo-router';
import { BookOpen, KeyRound, Plus, Search, SearchX } from 'lucide-react-native';
import { ActionButton } from '../../../components/buttons';
import { Chips } from '../../../components/Chips';
import { CourseCard, CourseGrid } from '../../../components/CourseCard';
import { EmptyState, Screen } from '../../../components/Layout';
import { SelectField } from '../../../components/fields';
import { ErrorState, LoadingList } from '../../../components/states';
import { FadeIn } from '../../../components/motion';
import { HStack } from '../../../components/ui/hstack';
import { Input, InputField, InputIcon, InputSlot } from '../../../components/ui/input';
import { Text } from '../../../components/ui/text';
import { useUser } from '../../../auth/session';
import { useCourses } from '../../../data/queries';
import type { CourseStatus } from '../../../data/types';
import { plural } from '../../../domain/format';
import { canCreateCourse } from '../../../domain/rules';
import { useColumns } from '../../../theme/useColumns';
import { useIsWide } from '../../../theme/useLayout';

type Filter = 'all' | CourseStatus;

/** Kursübersicht mit Suche, Statusfilter (Lehrkräfte) und für Admins „Alle Kurse“. */
export default function CoursesScreen() {
  const user = useUser();
  const router = useRouter();
  const columns = useColumns();
  const wide = useIsWide();
  const teacher = canCreateCourse(user.role);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [scope, setScope] = useState<'mine' | 'all'>('mine');
  const deferredSearch = useDeferredValue(search.trim());
  const courses = useCourses({ search: deferredSearch || undefined, status: filter === 'all' ? undefined : filter, scope });
  const items = courses.data?.items ?? [];
  const filtered = deferredSearch !== '' || filter !== 'all';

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
        <Input variant="outline" size="xl" className="flex-1 min-w-[240px] bg-background-0 rounded-xl border-outline-200 h-12">
          <InputSlot className="pl-3">
            <InputIcon as={Search} className="text-typography-400" />
          </InputSlot>
          <InputField value={search} onChangeText={setSearch} placeholder="Kurse durchsuchen" accessibilityLabel="Kurse durchsuchen" className="text-base" autoCorrect={false} />
        </Input>
        {user.role === 'Admin' && (
          <HStack style={{ minWidth: 200 }}>
            <SelectField
              inline
              label="Ansicht"
              value={scope}
              onChange={setScope}
              options={[
                { value: 'mine', label: 'Meine Kurse' },
                { value: 'all', label: 'Alle Kurse' },
              ]}
            />
          </HStack>
        )}
      </HStack>
      <Chips label="Status filtern" options={filters} value={filter} onChange={setFilter} />

      {courses.isPending ? (
        <LoadingList rows={3} />
      ) : courses.isError ? (
        <ErrorState error={courses.error} onRetry={() => courses.refetch()} />
      ) : items.length === 0 ? (
        filtered ? (
          <EmptyState icon={SearchX} title="Keine Treffer" text="Passe Suche oder Filter an." />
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
              <CourseCard course={c} onPress={() => router.push(`/kurse/${c.id}`)} />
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
