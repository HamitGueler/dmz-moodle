import React, { useState } from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { Ellipsis } from 'lucide-react-native';
import { ActionButton, IconButton } from './buttons';
import { HStack } from './ui/hstack';
import { useIsWide } from '../theme/useLayout';
import {
  Actionsheet,
  ActionsheetBackdrop,
  ActionsheetContent,
  ActionsheetDragIndicator,
  ActionsheetDragIndicatorWrapper,
  ActionsheetIcon,
  ActionsheetItem,
  ActionsheetItemText,
} from './ui/actionsheet';
import { Text } from './ui/text';

export type MenuAction = { label: string; icon: LucideIcon; onPress: () => void; tone?: 'neutral' | 'danger' };

/**
 * „Weitere Aktionen“ am Handy: seltene Aktionen in einem Actionsheet statt einer Knopfreihe,
 * die den Inhalt nach unten schiebt. Einträge mindestens 48 dp hoch.
 */
export function ActionMenu({ actions, title = 'Weitere Aktionen', compact }: { actions: MenuAction[]; title?: string; compact?: boolean }) {
  const [open, setOpen] = useState(false);
  if (actions.length === 0) return null;
  return (
    <>
      {compact ? (
        <IconButton icon={Ellipsis} label={title} onPress={() => setOpen(true)} />
      ) : (
        <ActionButton label="Mehr" icon={Ellipsis} variant="secondary" onPress={() => setOpen(true)} />
      )}
      <Actionsheet isOpen={open} onClose={() => setOpen(false)}>
        <ActionsheetBackdrop />
        <ActionsheetContent className="bg-background-50 pb-8">
          <ActionsheetDragIndicatorWrapper>
            <ActionsheetDragIndicator />
          </ActionsheetDragIndicatorWrapper>
          <Text bold className="self-start px-4 pt-2 pb-1 text-typography-900">{title}</Text>
          {actions.map((a) => (
            <ActionsheetItem
              key={a.label}
              accessibilityRole="button"
              accessibilityLabel={a.label}
              className="min-h-12 rounded-xl"
              onPress={() => {
                setOpen(false);
                a.onPress();
              }}
            >
              <ActionsheetIcon as={a.icon} className={a.tone === 'danger' ? 'text-error-600' : 'text-typography-700'} />
              <ActionsheetItemText className={a.tone === 'danger' ? 'text-error-600' : 'text-typography-900'}>{a.label}</ActionsheetItemText>
            </ActionsheetItem>
          ))}
        </ActionsheetContent>
      </Actionsheet>
    </>
  );
}

/**
 * Aktionen einer Zeile (Abschnitt, Material): am Laptop als kleine Symbolknöpfe nebeneinander,
 * am Handy hinter „⋯“, damit Titel nicht abgeschnitten werden und jedes Ziel 48 dp behält.
 */
export function RowActions({ actions, title }: { actions: MenuAction[]; title: string }) {
  const wide = useIsWide();
  if (actions.length === 0) return null;
  if (!wide && actions.length > 1) return <ActionMenu actions={actions} title={title} compact />;
  return (
    <HStack className="gap-0.5">
      {actions.map((a) => (
        <IconButton key={a.label} icon={a.icon} label={a.label} tone={a.tone} onPress={a.onPress} />
      ))}
    </HStack>
  );
}
