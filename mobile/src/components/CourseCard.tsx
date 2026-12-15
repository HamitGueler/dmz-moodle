import { Link } from 'expo-router';
import { coursePath } from '../domain/paths';
import React from 'react';
import { Animated, ImageBackground, View } from 'react-native';
import { BookOpen, ChevronRight, GraduationCap, Users } from 'lucide-react-native';
import type { CourseSummary } from '../data/types';
import { bannerColor, courseRoleLabel, plural } from '../domain/format';
import { brand } from '../theme';
import { usePressScale } from './motion';
import { StatusBadge, Tag } from './badges';
import { Heading } from './ui/heading';
import { HStack } from './ui/hstack';
import { Icon } from './ui/icon';
import { Pressable } from './ui/pressable';
import { Text } from './ui/text';
import { VStack } from './ui/vstack';

/**
 * Kurskarte (Ansicht „Kacheln“): farbiger Kopf (Farbe oder Bild des Kurses) mit Initial, Titel,
 * Kurzbeschreibung, Lehrkräfte und Zahlen. Im Web ein echter Link auf /kurse/{name}-{id}.
 */
export function CourseCard({ course }: { course: CourseSummary }) {
  const press = usePressScale('card');
  const accent = bannerColor(course);
  const image = course.banner?.imageUrl;
  const label = `${course.title}, ${course.teachers.join(', ') || 'ohne Lehrkraft'}${course.status !== 'Published' ? ', ' + (course.status === 'Draft' ? 'Entwurf' : 'archiviert') : ''}`;
  return (
    <Animated.View style={[press.style, { flex: 1 }]}>
      <Link href={coursePath(course)} asChild>
      <Pressable
        onPressIn={press.onPressIn}
        onPressOut={press.onPressOut}
        accessibilityRole="link"
        accessibilityLabel={label}
        className="flex-1 rounded-2xl bg-background-0 border border-outline-200 overflow-hidden data-[hover=true]:border-outline-400 data-[focus-visible=true]:border-primary-500"
      >
        <ImageBackground
          source={image ? { uri: image } : undefined}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          style={{ backgroundColor: accent, height: 84 }}
        >
        {/* Abdunkeln, damit Initial und Etiketten auch auf hellen Bildern lesbar bleiben. */}
        <View style={{ flex: 1, backgroundColor: image ? brand.scrim : 'transparent', paddingHorizontal: 16, paddingVertical: 14, justifyContent: 'space-between', flexDirection: 'row' }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
            <Text bold className="text-xl" style={{ color: brand.onSurface }}>
              {course.title.trim().charAt(0).toUpperCase()}
            </Text>
          </View>
          <HStack className="gap-1 flex-wrap justify-end">
            {course.status !== 'Published' && <StatusBadge status={course.status} />}
            {course.myRole === 'Teacher' && <Tag label={courseRoleLabel.Teacher} tone="accent" />}
          </HStack>
        </View>
        </ImageBackground>
        <VStack className="p-4 gap-2 flex-1">
          <Heading size="md" numberOfLines={2} className="text-typography-900">
            {course.title}
          </Heading>
          <AudienceTag course={course} />
          {!!course.description && (
            <Text size="sm" numberOfLines={2} className="text-typography-500">
              {course.description}
            </Text>
          )}
          <VStack className="flex-1" />
          <HStack className="items-center gap-1.5 mt-1">
            <Icon as={GraduationCap} size="sm" className="text-typography-500" />
            <Text size="xs" numberOfLines={1} className="text-typography-600 flex-1">
              {course.teachers.join(', ') || 'Keine Lehrkraft'}
            </Text>
          </HStack>
          <HStack className="items-center gap-4">
            <HStack className="items-center gap-1.5">
              <Icon as={BookOpen} size="sm" className="text-typography-500" />
              <Text size="xs" className="text-typography-600">{plural(course.sectionCount, 'Abschnitt', 'Abschnitte')}</Text>
            </HStack>
            <HStack className="items-center gap-1.5">
              <Icon as={Users} size="sm" className="text-typography-500" />
              <Text size="xs" className="text-typography-600">{plural(course.studentCount, 'Teilnehmende·r', 'Teilnehmende')}</Text>
            </HStack>
          </HStack>
        </VStack>
      </Pressable>
      </Link>
    </Animated.View>
  );
}

/** Kurszeile (Ansicht „Liste“): Farbpunkt, Titel, Lehrkräfte, Zahlen und Etiketten in einer Zeile. */
export function CourseRow({ course, wide }: { course: CourseSummary; wide: boolean }) {
  const label = `${course.title}, ${course.teachers.join(', ') || 'ohne Lehrkraft'}${course.status !== 'Published' ? ', ' + (course.status === 'Draft' ? 'Entwurf' : 'archiviert') : ''}`;
  const meta = [course.teachers.join(', ') || 'Keine Lehrkraft', plural(course.sectionCount, 'Abschnitt', 'Abschnitte'), plural(course.studentCount, 'Teilnehmende·r', 'Teilnehmende')];
  return (
    <Link href={coursePath(course)} asChild>
      <Pressable
        accessibilityRole="link"
        accessibilityLabel={label}
        className={`flex-row items-center gap-3 px-4 ${wide ? 'min-h-14 py-2.5' : 'min-h-16 py-3'} bg-background-0 data-[hover=true]:bg-secondary-50 data-[focus-visible=true]:bg-secondary-100`}
      >
        <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: bannerColor(course), alignItems: 'center', justifyContent: 'center' }}>
          <Text bold size="sm" style={{ color: brand.onSurface }}>{course.title.trim().charAt(0).toUpperCase()}</Text>
        </View>
        <VStack className="flex-1 min-w-0 gap-0.5">
          <Text bold numberOfLines={1} className="text-typography-900">{course.title}</Text>
          <Text size="xs" numberOfLines={1} className="text-typography-500">{wide ? meta.join(' · ') : meta[0]}</Text>
        </VStack>
        <HStack className="gap-1 items-center shrink-0">
          {wide && <AudienceTag course={course} />}
          {course.status !== 'Published' && <StatusBadge status={course.status} />}
          {course.myRole === 'Teacher' && <Tag label={courseRoleLabel.Teacher} tone="accent" />}
        </HStack>
        <Icon as={ChevronRight} size="sm" className="text-typography-400" />
      </Pressable>
    </Link>
  );
}

/** Liste: Zeilen in einer Karte, durch Linien getrennt. */
export function CourseList({ children }: { children: React.ReactNode[] }) {
  return (
    <VStack className="rounded-xl border border-outline-200 overflow-hidden bg-background-0" accessibilityRole="list">
      {children.map((child, i) => (
        <View key={i} style={i > 0 ? { borderTopWidth: 1 } : undefined} className="border-outline-100">
          {child}
        </View>
      ))}
    </VStack>
  );
}

/** Zielgruppe als kleines Etikett: die Kreise; bei reinen Schlüsselkursen nichts. */
export function AudienceTag({ course }: { course: Pick<CourseSummary, 'audience' | 'circles'> }) {
  if (course.audience === 'Circles') return <Tag label={course.circles.map((c) => c.name).join(' · ') || 'Kreise'} />;
  return null;
}

/** Raster: 1 Spalte am Handy, 2 auf Tablets, 3 am Desktop. */
export function CourseGrid({ children, columns }: { children: React.ReactNode[]; columns: number }) {
  const rows: React.ReactNode[][] = [];
  children.forEach((child, i) => {
    const row = Math.floor(i / columns);
    (rows[row] ??= []).push(child);
  });
  return (
    <VStack className="gap-4">
      {rows.map((row, r) => (
        <HStack key={r} className="gap-4 items-stretch">
          {row}
          {Array.from({ length: columns - row.length }, (_, i) => (
            <View key={`fill-${i}`} style={{ flex: 1 }} />
          ))}
        </HStack>
      ))}
    </VStack>
  );
}
