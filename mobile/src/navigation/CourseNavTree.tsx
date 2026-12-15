import React, { useState } from 'react';
import { Link, usePathname } from 'expo-router';
import { ChevronDown, ChevronRight } from 'lucide-react-native';
import { useUser } from '../auth/session';
import { HStack } from '../components/ui/hstack';
import { Icon } from '../components/ui/icon';
import { Pressable } from '../components/ui/pressable';
import { Text } from '../components/ui/text';
import { VStack } from '../components/ui/vstack';
import { useCircles, useCourses } from '../data/queries';
import type { CourseSummary } from '../data/types';
import { type CourseGroup, courseGroup, groupCourses } from '../domain/courseGroups';
import { courseIdFromSegment, coursePath } from '../domain/paths';
import { canCreateCourse } from '../domain/rules';
import { bannerColor } from '../domain/format';

const PER_GROUP = 8;
// Auf-/Zugeklappte Gruppen bleiben erhalten, auch wenn die Kursliste der Seitenleiste kurz eingeklappt war.
// at: der Kurs, in dem zuletzt umgeschaltet wurde. Öffnet man einen anderen Kurs der Gruppe, klappt sie wieder auf.
type Toggle = { expanded: boolean; at?: string };
let remembered: Partial<Record<CourseGroup, Toggle>> = {};
function remember(group: CourseGroup, toggle: Toggle) {
  remembered = { ...remembered, [group]: toggle };
  return remembered;
}

/** ID des geöffneten Kurses aus /kurse/{name}-{id}[/…]; sonst undefined. */
export function openCourseId(pathname: string): string | undefined {
  const match = /^\/kurse\/([^/]+)/.exec(pathname);
  const segment = match?.[1];
  if (!segment || segment === 'neu' || segment === 'beitreten') return undefined;
  return courseIdFromSegment(decodeURIComponent(segment));
}

/**
 * Bereich „Kurse“ in der Seitenleiste (README, Abschnitt 3 „Navigation“): Gruppen „Ich leite“,
 * „Mein Kreis“ und „Weitere Kurse“, jede auf- und zuklappbar. Anfangs zu; die Gruppe des geöffneten
 * Kurses klappt von selbst auf und markiert ihn. Archivierte Kurse stehen nur in der Kursübersicht.
 */
export function CourseNavTree() {
  const user = useUser();
  const pathname = usePathname();
  const courses = useCourses();
  const circles = useCircles();
  const [open, setOpen] = useState(remembered);
  const all = courses.data?.items ?? [];
  const currentId = openCourseId(pathname);
  const current = all.find((c) => c.id === currentId);
  const activeGroup = current ? courseGroup(current, user) : undefined;
  const isOpen = (g: CourseGroup) => (g === activeGroup && open[g]?.at !== currentId ? true : (open[g]?.expanded ?? false));

  if (courses.isPending) return <Text size="xs" className="px-11 py-2 text-typography-400">Kurse werden geladen …</Text>;
  if (courses.isError) return <Text size="xs" className="px-11 py-2 text-error-600">Kurse konnten nicht geladen werden.</Text>;

  const groups = groupCourses(all.filter((c) => c.status !== 'Archived'), user);
  const circleName = user.circleStatus === 'Confirmed' ? circles.data?.find((c) => c.id === user.circleId)?.name : undefined;
  const sections: { group: CourseGroup; title: string; items: CourseSummary[] }[] = [
    ...(canCreateCourse(user.role) ? [{ group: 'leite' as const, title: 'Ich leite', items: groups.leite }] : []),
    { group: 'kreis', title: circleName ? `Kreis: ${circleName}` : 'Mein Kreis', items: groups.kreis },
    { group: 'weitere', title: 'Weitere Kurse', items: groups.weitere },
  ];
  const toggle = (g: CourseGroup) => setOpen(remember(g, { expanded: !isOpen(g), at: currentId }));

  return (
    <VStack className="gap-0.5 pl-6 pb-2" accessibilityLabel="Meine Kurse">
      {sections.map((s) => {
        const expanded = isOpen(s.group);
        return (
          <VStack key={s.group} className="gap-0.5">
            <Pressable
              onPress={() => toggle(s.group)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              accessibilityLabel={`${s.title}, ${s.items.length} Kurse, ${expanded ? 'einklappen' : 'aufklappen'}`}
              className="min-h-10 flex-row items-center gap-1.5 px-2 rounded-lg data-[hover=true]:bg-secondary-100 data-[focus-visible=true]:border-2 data-[focus-visible=true]:border-primary-500"
            >
              <Icon as={expanded ? ChevronDown : ChevronRight} size="xs" className="text-typography-500" />
              <Text size="xs" bold className="flex-1 uppercase tracking-wide text-typography-500" numberOfLines={1}>{s.title}</Text>
              <Text size="xs" className="text-typography-400">{s.items.length}</Text>
            </Pressable>
            {expanded && (
              <VStack className="gap-0.5 pb-1" accessibilityRole="list">
                {s.items.length === 0 && (
                  <Text size="xs" className="px-3 pl-7 pb-1 text-typography-400">
                    {s.group === 'weitere' ? 'Per Kursschlüssel beitreten' : s.group === 'kreis' && !circleName ? 'Keinem Kreis zugeordnet' : 'Keine Kurse'}
                  </Text>
                )}
                {s.items.slice(0, PER_GROUP).map((c) => {
                  const selected = c.id === currentId;
                  return (
                    <Link key={c.id} href={coursePath(c)} asChild>
                      <Pressable
                        accessibilityRole="link"
                        accessibilityState={{ selected }}
                        aria-current={selected ? 'page' : undefined}
                        accessibilityLabel={c.title}
                        className={`min-h-10 flex-row items-center gap-2.5 pl-7 pr-3 rounded-lg ${selected ? 'bg-tertiary-100' : 'data-[hover=true]:bg-secondary-100'} data-[focus-visible=true]:border-2 data-[focus-visible=true]:border-primary-500`}
                      >
                        <VStack style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: bannerColor(c) }} />
                        <Text size="sm" numberOfLines={1} className={`flex-1 min-w-0 ${selected ? 'text-primary-500 font-semibold' : 'text-typography-700'}`}>{c.title}</Text>
                      </Pressable>
                    </Link>
                  );
                })}
                {s.items.length > PER_GROUP && (
                  <Link href={`/kurse?ansicht=${s.group}`} asChild>
                    <Pressable accessibilityRole="link" className="min-h-10 justify-center pl-7 pr-3 rounded-lg data-[hover=true]:bg-secondary-100">
                      <HStack><Text size="xs" className="text-primary-500">Alle {s.items.length} anzeigen</Text></HStack>
                    </Pressable>
                  </Link>
                )}
              </VStack>
            )}
          </VStack>
        );
      })}
    </VStack>
  );
}
