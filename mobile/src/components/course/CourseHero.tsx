import React from 'react';
import { ImageBackground, View } from 'react-native';
import { GraduationCap, Users } from 'lucide-react-native';
import type { CourseDetail } from '../../data/types';
import { bannerColor, courseRoleLabel, formatRelative, plural } from '../../domain/format';
import { brand } from '../../theme';
import { StatusBadge, Tag } from '../badges';
import { Heading } from '../ui/heading';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';

/** Kopf der Kursseite in der Kursfarbe: Titel, Status, Lehrkräfte, Zahlen, Beschreibung. */
export function CourseHero({ course }: { course: CourseDetail }) {
  return (
    <View style={{ borderRadius: 20, overflow: 'hidden' }}>
      <ImageBackground source={course.banner?.imageUrl ? { uri: course.banner.imageUrl } : undefined} resizeMode="cover" accessibilityIgnoresInvertColors style={{ backgroundColor: bannerColor(course) }}>
      <VStack className="p-5 gap-3" style={{ backgroundColor: course.banner?.imageUrl ? brand.scrim : 'transparent', minHeight: course.banner?.imageUrl ? 180 : undefined, justifyContent: 'flex-end' }}>
        <HStack className="gap-2 flex-wrap">
          <StatusBadge status={course.status} />
          {course.myRole && <Tag label={courseRoleLabel[course.myRole]} tone="accent" />}
        </HStack>
        <Heading size="2xl" style={{ color: brand.onSurface }} accessibilityRole="header">
          {course.title}
        </Heading>
        <HStack className="gap-5 flex-wrap">
          <HStack className="items-center gap-1.5">
            <Icon as={GraduationCap} size="sm" style={{ color: brand.accent }} />
            <Text size="sm" style={{ color: brand.onSurfaceMuted }}>{course.teachers.join(', ') || 'Keine Lehrkraft'}</Text>
          </HStack>
          <HStack className="items-center gap-1.5">
            <Icon as={Users} size="sm" style={{ color: brand.accent }} />
            <Text size="sm" style={{ color: brand.onSurfaceMuted }}>{plural(course.studentCount, 'Teilnehmende·r', 'Teilnehmende')}</Text>
          </HStack>
        </HStack>
      </VStack>
      </ImageBackground>
      {!!course.description && (
        <VStack className="bg-background-0 border border-t-0 border-outline-200 p-5 gap-2" style={{ borderBottomLeftRadius: 20, borderBottomRightRadius: 20 }}>
          <Text className="text-typography-700 leading-relaxed">{course.description}</Text>
          <Text size="xs" className="text-typography-400">Zuletzt geändert {formatRelative(course.updatedAt)}</Text>
        </VStack>
      )}
    </View>
  );
}
