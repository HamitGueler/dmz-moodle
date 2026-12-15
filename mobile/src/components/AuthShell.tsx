import React from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BookOpen, ClipboardCheck, GraduationCap, LucideIcon } from 'lucide-react-native';
import { AppLogo } from './AppLogo';
import { Heading } from './ui/heading';
import { HStack } from './ui/hstack';
import { Icon } from './ui/icon';
import { Text } from './ui/text';
import { VStack } from './ui/vstack';
import { useIsWide } from '../theme/useLayout';
import { brand, layout } from '../theme';

const highlights: { icon: LucideIcon; text: string }[] = [
  { icon: BookOpen, text: 'Kurse mit Material, Abschnitten und Aufgaben' },
  { icon: ClipboardCheck, text: 'Quizze und Prüfungen mit Bewertung' },
  { icon: GraduationCap, text: 'Lernfortschritt immer im Blick' },
];

/**
 * Rahmen für Anmelden und Registrieren: ab Laptop-Breite zweigeteilt (links Marineblau mit
 * Logo und Kurzvorstellung, rechts das Formular), am Handy Logo-Kopf über dem Formular.
 */
export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const wide = useIsWide();
  const form = (
    <VStack className="gap-5 w-full" style={{ maxWidth: layout.loginMaxWidth, alignSelf: 'center' }}>
      <VStack className="gap-1">
        <Heading size="2xl" accessibilityRole="header" className="text-typography-900">
          {title}
        </Heading>
        <Text className="text-typography-500">{subtitle}</Text>
      </VStack>
      {children}
    </VStack>
  );
  return (
    <KeyboardAvoidingView className="flex-1 bg-background-50" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {wide ? (
        <HStack className="flex-1">
          <VStack className="justify-between p-12" style={{ width: '44%', maxWidth: 560, backgroundColor: brand.surface }}>
            <HStack className="items-center gap-3">
              <AppLogo size={56} />
              <VStack>
                <Text bold className="text-xl" style={{ color: brand.onSurface }}>DMZ Moodle</Text>
                <Text size="sm" style={{ color: brand.accent }}>Deutsches Muslimisches Zentrum</Text>
              </VStack>
            </HStack>
            <VStack className="gap-6">
              <Heading size="3xl" style={{ color: brand.onSurface }}>Gemeinsam lernen.{'\n'}Wissen bewahren.</Heading>
              <VStack className="gap-4">
                {highlights.map((h) => (
                  <HStack key={h.text} className="items-center gap-3">
                    <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: brand.accentWash, alignItems: 'center', justifyContent: 'center' }}>
                      <Icon as={h.icon} size="md" style={{ color: brand.accent }} />
                    </View>
                    <Text style={{ color: brand.muted }}>{h.text}</Text>
                  </HStack>
                ))}
              </VStack>
            </VStack>
            <Text size="xs" style={{ color: brand.subtle }}>© DMZ Berlin · Lernplattform der Gemeinschaft</Text>
          </VStack>
          <ScrollView className="flex-1" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 48 }} keyboardShouldPersistTaps="handled">
            {form}
          </ScrollView>
        </HStack>
      ) : (
        <ScrollView contentContainerStyle={{ flexGrow: 1, paddingBottom: insets.bottom + 24 }} keyboardShouldPersistTaps="handled">
          <VStack className="items-center gap-3 px-6 pb-10 rounded-b-[32px]" style={{ paddingTop: insets.top + 32, backgroundColor: brand.surface }}>
            <AppLogo size={72} />
            <Text bold className="text-xl" style={{ color: brand.onSurface }}>DMZ Moodle</Text>
            <Text size="sm" style={{ color: brand.accent }}>Lernplattform des Deutschen Muslimischen Zentrums</Text>
          </VStack>
          <View style={{ paddingHorizontal: layout.gutter, paddingTop: 28 }}>{form}</View>
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
