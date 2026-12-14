import React, { useCallback } from 'react';
import { Pressable } from 'react-native';
import { CircleAlert, CircleCheck, Inbox, Info, LucideIcon, MessageCircleMore } from 'lucide-react-native';
import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogBody,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
} from './ui/alert-dialog';
import { Button, ButtonText } from './ui/button';
import { Heading } from './ui/heading';
import { HStack } from './ui/hstack';
import { Icon } from './ui/icon';
import { Text } from './ui/text';
import { Toast, ToastDescription, ToastTitle, useToast } from './ui/toast';
import { VStack } from './ui/vstack';

/**
 * Rückmeldungen statt nativer Alert-Dialoge (README, Abschnitt 3):
 * - ConfirmDialog (gluestack AlertDialog) für Rückfragen vor folgenreichen Aktionen,
 * - useNotify (gluestack Toast) für kurze Erfolgs-, Fehler- und Kommentar-Hinweise.
 */

type ConfirmProps = {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
  /** Nur für den Abbrechen-Knopf, nicht für Schließen per Hintergrund/Zurück. */
  onCancel?: () => void;
  onClose: () => void;
  /** Reiner Hinweis mit nur einem Knopf. */
  hideCancel?: boolean;
};

export function ConfirmDialog({ isOpen, title, message, confirmLabel, cancelLabel = 'Abbrechen', destructive, onConfirm, onCancel, onClose, hideCancel }: ConfirmProps) {
  return (
    <AlertDialog isOpen={isOpen} onClose={onClose} size="md">
      <AlertDialogBackdrop />
      <AlertDialogContent className="rounded-2xl bg-background-0 p-6 gap-4">
        <AlertDialogHeader>
          <Heading size="md" className="text-typography-900">{title}</Heading>
        </AlertDialogHeader>
        <AlertDialogBody>
          <Text className="text-typography-600">{message}</Text>
        </AlertDialogBody>
        <AlertDialogFooter className="gap-3">
          {!hideCancel && (
            <Button variant="outline" action="secondary" size="lg" className="flex-1 rounded-xl border-outline-300"
              onPress={() => {
                onCancel?.();
                onClose();
              }}
            >
              <ButtonText className="text-typography-900">{cancelLabel}</ButtonText>
            </Button>
          )}
          <Button
            action={destructive ? 'negative' : 'primary'}
            size="lg"
            className="flex-1 rounded-xl"
            onPress={() => {
              onConfirm();
              onClose();
            }}
          >
            <ButtonText>{confirmLabel}</ButtonText>
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

type NotifyKind = 'success' | 'error' | 'info' | 'comment' | 'request';

const kinds: Record<NotifyKind, { action: 'success' | 'error' | 'info' | 'muted'; icon: LucideIcon; bg: string }> = {
  success: { action: 'success', icon: CircleCheck, bg: 'bg-primary-500' },
  error: { action: 'error', icon: CircleAlert, bg: 'bg-error-600' },
  info: { action: 'info', icon: Info, bg: 'bg-primary-500' },
  comment: { action: 'muted', icon: MessageCircleMore, bg: 'bg-primary-500' },
  request: { action: 'muted', icon: Inbox, bg: 'bg-primary-500' },
};

/** Kurzer Hinweis oben im Bild; mit onPress antippbar (z. B. "Kommentar öffnen"). */
export function useNotify() {
  const toast = useToast();
  return useCallback(
    (kind: NotifyKind, title: string, description?: string, onPress?: () => void) => {
      const k = kinds[kind];
      toast.show({
        placement: 'top',
        duration: kind === 'comment' || kind === 'request' ? 6000 : 3000,
        render: ({ id }) => (
          <Pressable
            disabled={!onPress}
            onPress={() => {
              toast.close(id);
              onPress?.();
            }}
            accessibilityRole={onPress ? 'button' : 'alert'}
          >
            <Toast nativeID={`toast-${id}`} action={k.action} variant="solid" className={`rounded-2xl mx-4 min-w-[300px] max-w-[440px] ${k.bg}`}>
              <HStack className="gap-3 items-start">
                <Icon as={k.icon} size="lg" className="text-tertiary-200 mt-0.5" />
                <VStack className="flex-1 gap-0.5">
                  <ToastTitle className="text-typography-0 font-semibold">{title}</ToastTitle>
                  {!!description && <ToastDescription className="text-secondary-300">{description}</ToastDescription>}
                </VStack>
              </HStack>
            </Toast>
          </Pressable>
        ),
      });
    },
    [toast],
  );
}
