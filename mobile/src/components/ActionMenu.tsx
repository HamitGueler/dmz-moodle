import React, { useState } from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { Ellipsis } from 'lucide-react-native';
import { ActionButton } from './buttons';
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
export function ActionMenu({ actions, title = 'Weitere Aktionen' }: { actions: MenuAction[]; title?: string }) {
  const [open, setOpen] = useState(false);
  if (actions.length === 0) return null;
  return (
    <>
      <ActionButton label="Mehr" icon={Ellipsis} variant="secondary" onPress={() => setOpen(true)} />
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
