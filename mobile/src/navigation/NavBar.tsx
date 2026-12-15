import { ScrollView, StyleSheet } from 'react-native';
import React, { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BookOpen, ChevronDown, ChevronRight, LucideIcon, ShieldCheck, UserRound } from 'lucide-react-native';
import { CourseNavTree } from './CourseNavTree';
import { PreviewAddress } from './PreviewAddress';
import { AppLogo } from '../components/AppLogo';
import { HStack } from '../components/ui/hstack';
import { Icon } from '../components/ui/icon';
import { Pressable } from '../components/ui/pressable';
import { Text } from '../components/ui/text';
import { VStack } from '../components/ui/vstack';
import { Avatar, AvatarFallbackText } from '../components/ui/avatar';
import { useUser } from '../auth/session';
import { roleLabel } from '../domain/format';
import { layout } from '../theme';
import { BUILD } from '../data/config';

/**
 * Hauptnavigation (README, Abschnitt 3 „Navigation“): unten als Tab-Leiste am Handy, links als
 * Seitenleiste ab Laptop-Breite. Dieselben Einträge; „Verwaltung“ nur für Admins.
 */
export const tabMeta: Record<string, { label: string; icon: LucideIcon }> = {
  kurse: { label: 'Kurse', icon: BookOpen },
  verwaltung: { label: 'Verwaltung', icon: ShieldCheck },
  profil: { label: 'Profil', icon: UserRound },
};

function useVisibleRoutes({ state, descriptors }: BottomTabBarProps) {
  return state.routes.filter((r) => {
    // Expo Router übersetzt `href: null` in `tabBarItemStyle: { display: 'none' }`.
    const style = StyleSheet.flatten(descriptors[r.key]?.options.tabBarItemStyle);
    return Boolean(tabMeta[r.name]) && style?.display !== 'none';
  });
}

function go(props: BottomTabBarProps, routeKey: string, name: string, focused: boolean) {
  const event = props.navigation.emit({ type: 'tabPress', target: routeKey, canPreventDefault: true });
  if (!event.defaultPrevented) {
    // Erneutes Tippen auf den aktiven Bereich führt zu dessen Startseite zurück.
    if (focused) props.navigation.navigate(name, { screen: 'index' });
    else props.navigation.navigate(name);
  }
}

export function BottomBar(props: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const routes = useVisibleRoutes(props);
  const activeName = props.state.routes[props.state.index]?.name;
  return (
    <HStack className="bg-background-0 border-t border-outline-200 px-2 pt-1.5" style={{ paddingBottom: Math.max(insets.bottom, 8) }} accessibilityRole="tablist">
      {routes.map((r) => {
        const meta = tabMeta[r.name]!;
        const focused = r.name === activeName;
        return (
          <Pressable
            key={r.key}
            onPress={() => go(props, r.key, r.name, focused)}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={meta.label}
            className="flex-1 items-center justify-center min-h-14 gap-1 rounded-xl"
          >
            <VStack className={`items-center justify-center w-16 h-8 rounded-full ${focused ? 'bg-tertiary-200' : ''}`}>
              <Icon as={meta.icon} size="lg" className={focused ? 'text-primary-500' : 'text-typography-500'} />
            </VStack>
            <Text size="xs" className={focused ? 'text-primary-500 font-bold' : 'text-typography-500 font-medium'}>
              {meta.label}
            </Text>
          </Pressable>
        );
      })}
    </HStack>
  );
}

export function SideBar(props: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const user = useUser();
  const routes = useVisibleRoutes(props);
  const activeName = props.state.routes[props.state.index]?.name;
  const [coursesOpen, setCoursesOpen] = useState(true);
  return (
    <VStack
      className="bg-background-0 border-r border-outline-200 px-3 gap-1"
      style={{ width: layout.sideNavWidth, paddingTop: insets.top + 28, paddingBottom: insets.bottom + 20 }}
      accessibilityRole="tablist"
    >
      <HStack className="items-center gap-3 px-2 mb-6">
        <AppLogo size={44} />
        <VStack>
          <Text bold className="text-typography-900 text-lg leading-tight">DMZ Moodle</Text>
          <Text size="xs" className="text-typography-500">Lernplattform</Text>
        </VStack>
      </HStack>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 2 }} showsVerticalScrollIndicator={false}>
        {routes.map((r) => {
          const meta = tabMeta[r.name]!;
          const focused = r.name === activeName;
          const isCourses = r.name === 'kurse';
          return (
            <React.Fragment key={r.key}>
              {/* Hervorhebung über die ganze Zeile, damit „Kurse“ mit Aufklapp-Pfeil so breit ist wie die anderen Einträge. */}
              <HStack className={`items-center rounded-lg ${focused ? 'bg-tertiary-200' : ''}`}>
                <Pressable
                  onPress={() => go(props, r.key, r.name, focused)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: focused }}
                  accessibilityLabel={meta.label}
                  className={`flex-1 flex-row items-center gap-3 px-3 min-h-12 rounded-lg ${focused ? '' : 'data-[hover=true]:bg-secondary-100'} data-[focus-visible=true]:border-2 data-[focus-visible=true]:border-primary-500`}
                >
                  <Icon as={meta.icon} size="md" className={focused ? 'text-primary-500' : 'text-typography-500'} />
                  <Text size="sm" className={focused ? 'text-primary-500 font-bold' : 'text-typography-700 font-medium'}>{meta.label}</Text>
                </Pressable>
                {isCourses && (
                  <Pressable
                    onPress={() => setCoursesOpen((o) => !o)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: coursesOpen }}
                    accessibilityLabel={coursesOpen ? 'Kursliste einklappen' : 'Kursliste aufklappen'}
                    className={`w-12 h-12 items-center justify-center rounded-lg ${focused ? 'data-[hover=true]:bg-tertiary-300' : 'data-[hover=true]:bg-secondary-100'} data-[focus-visible=true]:border-2 data-[focus-visible=true]:border-primary-500`}
                  >
                    <Icon as={coursesOpen ? ChevronDown : ChevronRight} size="sm" className="text-typography-500" />
                  </Pressable>
                )}
              </HStack>
              {isCourses && coursesOpen && <CourseNavTree />}
            </React.Fragment>
          );
        })}
      </ScrollView>
      <HStack className="items-center gap-3 px-2 pt-4 border-t border-outline-200">
        <Avatar size="sm" className="bg-primary-500">
          <AvatarFallbackText className="text-typography-0">{user.displayName}</AvatarFallbackText>
        </Avatar>
        <VStack className="flex-1">
          <Text bold size="sm" className="text-typography-900" numberOfLines={1}>{user.displayName}</Text>
          <Text size="xs" className="text-typography-500" numberOfLines={1}>{roleLabel[user.role]}</Text>
          <Text size="2xs" className="text-typography-400" numberOfLines={1} accessibilityLabel={`Stand ${BUILD}`}>Stand {BUILD}</Text>
          <PreviewAddress />
        </VStack>
      </HStack>
    </VStack>
  );
}
