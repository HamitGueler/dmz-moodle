import React from 'react';
import { Link, usePathname } from 'expo-router';
import { useUser } from '../auth/session';
import { HStack } from '../components/ui/hstack';
import { Pressable } from '../components/ui/pressable';
import { Text } from '../components/ui/text';
import { VStack } from '../components/ui/vstack';
import { useCircles, useCourses } from '../data/queries';
import type { CourseSummary } from '../data/types';
import { type CourseGroup, groupCourses } from '../domain/courseGroups';
import { canCreateCourse } from '../domain/rules';
import { bannerColor } from '../domain/format';

const PER_GROUP = 8;

/**
 * Aufgeklappter Bereich „Kurse“ in der Seitenleiste (README, Abschnitt 3 „Navigation“): Gruppen
 * „Ich leite“, „Mein Kreis: …“ und „Weitere Kurse“ mit ihren Kursen. Ein Klick öffnet /kurse/{id};
 * der geöffnete Kurs ist markiert. Archivierte Kurse stehen nur in der Kursliste.
 */
export function CourseNavTree() {
  const user = useUser();
  const pathname = usePathname();
  const courses = useCourses();
  const circles = useCircles();
  if (courses.isPending) return <Text size="xs" className="px-11 py-2 text-typography-400">Kurse werden geladen …</Text>;
  if (courses.isError) return <Text size="xs" className="px-11 py-2 text-error-600">Kurse konnten nicht geladen werden.</Text>;
  const active = (courses.data?.items ?? []).filter((c) => c.status !== 'Archived');
  const groups = groupCourses(active, user);
  const circleName = user.circleStatus === 'Confirmed' ? circles.data?.find((c) => c.id === user.circleId)?.name : undefined;
  const sections: { group: CourseGroup; title: string; items: CourseSummary[] }[] = [
    ...(canCreateCourse(user.role) ? [{ group: 'leite' as const, title: 'Ich leite', items: groups.leite }] : []),
    { group: 'kreis', title: circleName ? `Kreis: ${circleName}` : 'Mein Kreis', items: groups.kreis },
    { group: 'weitere', title: 'Weitere Kurse', items: groups.weitere },
  ];
  // Leere Gruppen nur zeigen, wenn es sonst gar nichts gibt (dann mit Hinweis auf den Kursschlüssel).
  const visible = sections.filter((s) => s.items.length > 0);
  const shown = visible.length > 0 ? visible : sections.filter((s) => s.group === 'weitere');
  return (
    <VStack className="gap-2 pl-6 pb-2" accessibilityRole="list" accessibilityLabel="Meine Kurse">
      {shown.map((s) => (
        <VStack key={s.group} className="gap-0.5">
          <Link href={`/kurse?ansicht=${s.group}`} asChild>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`${s.title}: alle ${s.items.length} Kurse anzeigen`}
            className="min-h-12 justify-center px-3 rounded-lg data-[hover=true]:bg-secondary-100 data-[focus-visible=true]:border-2 data-[focus-visible=true]:border-primary-500"
          >
            <HStack className="items-center gap-2">
              <Text size="xs" bold className="flex-1 uppercase tracking-wide text-typography-500" numberOfLines={1}>{s.title}</Text>
              <Text size="xs" className="text-typography-400">{s.items.length}</Text>
            </HStack>
          </Pressable>
          </Link>
          {s.items.length === 0 && <Text size="xs" className="px-3 pb-1 text-typography-400">{s.group === 'weitere' ? 'Per Kursschlüssel beitreten' : 'Keine Kurse'}</Text>}
          {s.items.slice(0, PER_GROUP).map((c) => {
            const selected = pathname === `/kurse/${c.id}` || pathname.startsWith(`/kurse/${c.id}/`);
            return (
              <Link key={c.id} href={`/kurse/${c.id}`} asChild>
              <Pressable
                accessibilityRole="link"
                accessibilityState={{ selected }}
                accessibilityLabel={c.title}
                className={`min-h-12 flex-row items-center gap-2.5 px-3 rounded-lg ${selected ? 'bg-tertiary-100' : 'data-[hover=true]:bg-secondary-100'} data-[focus-visible=true]:border-2 data-[focus-visible=true]:border-primary-500`}
              >
                <VStack style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: bannerColor(c) }} />
                <Text size="sm" numberOfLines={1} className={`flex-1 ${selected ? 'text-primary-500 font-semibold' : 'text-typography-700'}`}>{c.title}</Text>
              </Pressable>
              </Link>
            );
          })}
          {s.items.length > PER_GROUP && (
            <Link href={`/kurse?ansicht=${s.group}`} asChild>
              <Pressable accessibilityRole="link" className="min-h-12 justify-center px-3 rounded-lg data-[hover=true]:bg-secondary-100">
                <Text size="xs" className="text-primary-500">Alle {s.items.length} anzeigen</Text>
              </Pressable>
            </Link>
          )}
        </VStack>
      ))}
    </VStack>
  );
}
