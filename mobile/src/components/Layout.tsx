import React from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleProp, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, CircleAlert, CircleCheck, FlaskConical, Info, LucideIcon, TriangleAlert } from 'lucide-react-native';
import { Alert, AlertIcon, AlertText } from './ui/alert';
import { Box } from './ui/box';
import { Button, ButtonText } from './ui/button';
import { Card } from './ui/card';
import { Center } from './ui/center';
import { Divider } from './ui/divider';
import { Heading } from './ui/heading';
import { HStack } from './ui/hstack';
import { Icon } from './ui/icon';
import { Pressable } from './ui/pressable';
import { Text } from './ui/text';
import { VStack } from './ui/vstack';
import { FadeIn } from './motion';
import { useThemeColors } from '../theme/useThemeColors';
import { layout } from '../theme';
import { useIsWide } from '../theme/useLayout';
import { Link, type Href } from 'expo-router';

/**
 * Seitengerüst und wiederkehrende Kompositionen aus gluestack-ui-Komponenten
 * (README, Abschnitt 3). Farben und Abstände kommen über Tailwind-Klassen, deren
 * Werte aus src/theme erzeugt werden.
 */

export type Crumb = { label: string; href?: Href };

type ScreenProps = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  headerRight?: React.ReactNode;
  /** Fixierte Aktionsleiste unten (z. B. "Einreichen"). */
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** true, wenn der Screen über einer Tab-Leiste liegt (dann kein unterer Safe-Area-Abstand). */
  hasTabBar?: boolean;
  /** Herunterziehen zum Aktualisieren (nur Server-Modus, siehe useRefreshProps). */
  onRefresh?: () => void;
  refreshing?: boolean;
  /**
   * Pfad über dem Titel (nur ab 900 px), z. B. Kurse › Tajwid › Teilnehmende. Spiegelt die Adresse
   * (README, Abschnitt 3 „Adressen“); jeder Teil außer dem letzten ist ein echter Link.
   */
  breadcrumbs?: Crumb[];
  /** Schmalere Inhaltsbreite auf großen Bildschirmen. Standard: ja bei Unterseiten mit Zurück (Detail, Formular). */
  narrow?: boolean;
};

export function Screen({ title, subtitle, onBack, headerRight, footer, children, hasTabBar = true, onRefresh, refreshing = false, narrow, breadcrumbs }: ScreenProps) {
  const insets = useSafeAreaInsets();
  const { primary } = useThemeColors();
  const wide = useIsWide();
  const bottomInset = hasTabBar ? 0 : insets.bottom;
  // Breite Fenster: Inhalt zentriert mit Maximalbreite statt bis zum Rand gestreckt.
  const column = wide ? ({ width: '100%', maxWidth: (narrow ?? !!onBack) ? layout.narrowMaxWidth : layout.contentMaxWidth, alignSelf: 'center' } as const) : undefined;
  const gutter = wide ? layout.gutterWide : layout.gutter;
  return (
    <KeyboardAvoidingView className="flex-1 bg-background-50" behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Box className="pb-3 bg-background-50" style={{ paddingTop: insets.top + (wide ? 24 : 8), paddingHorizontal: gutter }}>
        {wide && !!breadcrumbs?.length && <Breadcrumbs items={breadcrumbs} style={column} />}
        <HStack className="items-center gap-2 min-h-11" style={column}>
          {onBack && (
            <Pressable
              onPress={onBack}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="Zurück"
              className="w-11 h-11 -ml-3 items-center justify-center rounded-full data-[active=true]:bg-secondary-200"
            >
              <Icon as={ChevronLeft} size="xl" className="text-primary-500" />
            </Pressable>
          )}
          <VStack className="flex-1">
            <Heading size={onBack ? 'lg' : wide ? 'xl' : '2xl'} accessibilityRole="header" numberOfLines={1}>
              {title}
            </Heading>
            {!!subtitle && <Text size="sm" className="text-typography-500">{subtitle}</Text>}
          </VStack>
          {headerRight}
        </HStack>
      </Box>
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: 8, gap: 16, paddingBottom: (footer ? 24 : 32) + bottomInset }}
        keyboardShouldPersistTaps="handled"
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[primary]} tintColor={primary} /> : undefined}
      >
        {column ? <VStack style={[column, { gap: 16 }]}>{children}</VStack> : children}
      </ScrollView>
      {footer && (
        <Box className="pt-3 bg-background-0 border-t border-outline-200" style={{ paddingBottom: bottomInset + 12, paddingHorizontal: gutter }}>
          <VStack className="gap-2" style={column}>
            {footer}
          </VStack>
        </Box>
      )}
    </KeyboardAvoidingView>
  );
}

function Breadcrumbs({ items, style }: { items: Crumb[]; style?: StyleProp<ViewStyle> }) {
  return (
    <HStack className="items-center gap-1 mb-1 flex-wrap" style={style} accessibilityLabel={`Pfad: ${items.map((c) => c.label).join(', ')}`}>
      {items.map((c, i) => {
        const last = i === items.length - 1;
        return (
          <HStack key={`${i}-${c.label}`} className="items-center gap-1">
            {c.href && !last ? (
              <Link href={c.href} className="text-sm text-typography-500 hover:text-primary-500 hover:underline" numberOfLines={1}>
                {c.label}
              </Link>
            ) : (
              <Text size="sm" numberOfLines={1} className={last ? 'text-typography-800 font-medium' : 'text-typography-500'}>
                {c.label}
              </Text>
            )}
            {!last && <Icon as={ChevronRight} size="xs" className="text-typography-400" />}
          </HStack>
        );
      })}
    </HStack>
  );
}

/** Weiße Karte mit Rahmen; mit onPress als ganze Fläche antippbar. */
export function Panel({ children, onPress, className, accessibilityLabel, style }: { children: React.ReactNode; onPress?: () => void; className?: string; accessibilityLabel?: string; style?: StyleProp<ViewStyle> }) {
  const wide = useIsWide();
  const base = `bg-background-0 border border-outline-200 ${wide ? 'rounded-xl' : 'rounded-2xl'} p-4 gap-2 ${className ?? ''}`;
  if (!onPress) return <Card className={base} style={style}>{children}</Card>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={style} className={`${base} data-[hover=true]:border-outline-300 data-[active=true]:bg-secondary-50 data-[active=true]:border-outline-300 data-[focus-visible=true]:border-primary-500`}>
      {children}
    </Pressable>
  );
}

export function SectionHeader({ title, actionLabel, onAction }: { title: string; actionLabel?: string; onAction?: () => void }) {
  return (
    <HStack className="items-center justify-between mt-2">
      <Heading size="sm" accessibilityRole="header">
        {title}
      </Heading>
      {actionLabel && onAction && (
        <Button variant="link" size="sm" onPress={onAction}>
          <ButtonText className="text-secondary-900">{actionLabel}</ButtonText>
        </Button>
      )}
    </HStack>
  );
}

type Tone = 'info' | 'success' | 'warning' | 'danger' | 'neutral';

const tones: Record<Tone, { action: 'info' | 'success' | 'warning' | 'error' | 'muted'; icon: LucideIcon; fg: string }> = {
  info: { action: 'info', icon: Info, fg: 'text-info-600' },
  success: { action: 'success', icon: CircleCheck, fg: 'text-success-600' },
  warning: { action: 'warning', icon: TriangleAlert, fg: 'text-warning-700' },
  danger: { action: 'error', icon: CircleAlert, fg: 'text-error-600' },
  neutral: { action: 'muted', icon: FlaskConical, fg: 'text-primary-500' },
};

/** Hinweis mit optionalem Titel: gluestack Alert. */
export function Banner({ tone = 'info', title, children, icon }: { tone?: Tone; title?: string; children?: React.ReactNode; icon?: LucideIcon }) {
  const t = tones[tone];
  return (
    <Alert action={t.action} className="items-start rounded-xl gap-3" accessibilityRole="summary">
      <AlertIcon as={icon ?? t.icon} size="lg" className={`${t.fg} mt-0.5`} />
      <VStack className="flex-1 gap-0.5">
        {!!title && <AlertText bold className={t.fg}>{title}</AlertText>}
        {children != null && (React.isValidElement(children) ? children : <AlertText size="sm" className={t.fg}>{children}</AlertText>)}
      </VStack>
    </Alert>
  );
}

export function EmptyState({ icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: React.ReactNode }) {
  return (
    <FadeIn>
      <Center className="py-8 px-4 gap-2">
        <Center className="w-20 h-20 rounded-full bg-background-0 border border-outline-200 mb-2" importantForAccessibility="no-hide-descendants">
          <Center className="w-14 h-14 rounded-full bg-secondary-200">
            <Icon as={icon} size="xl" className="text-secondary-900" />
          </Center>
        </Center>
        <Heading size="sm" className="text-center" accessibilityRole="header">
          {title}
        </Heading>
        {!!text && <Text size="sm" className="text-center text-typography-500 max-w-[280px]">{text}</Text>}
        {action && <Box className="mt-2 self-stretch">{action}</Box>}
      </Center>
    </FadeIn>
  );
}

export function InfoRow({ label, value, icon }: { label: string; value: string; icon?: LucideIcon }) {
  return (
    <HStack className="items-center gap-2 min-h-8">
      {icon && <Icon as={icon} size="md" className="text-secondary-900" />}
      <Text size="sm" className="flex-1 text-typography-500">{label}</Text>
      <Text bold className="shrink text-right text-typography-900">{value}</Text>
    </HStack>
  );
}

export { Divider };
