import React from 'react';
import { CloudOff, LucideIcon } from 'lucide-react-native';
import { errorMessage } from '../data/api';
import { Button, ButtonText } from './ui/button';
import { Skeleton } from './ui/skeleton';
import { VStack } from './ui/vstack';
import { EmptyState } from './Layout';

/**
 * Lade-, Leer- und Fehlerzustände (README, Abschnitt 3): jede Ansicht zeigt eins davon statt
 * einer leeren Fläche. Fehler nennen die Ursache und bieten „Erneut versuchen“.
 */
export function LoadingList({ rows = 3, label = 'Wird geladen' }: { rows?: number; label?: string }) {
  return (
    <VStack className="gap-3" accessibilityLabel={label} accessibilityRole="progressbar">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} variant="rounded" className="h-28 rounded-2xl" />
      ))}
    </VStack>
  );
}

export function ErrorState({ error, onRetry, title = 'Laden fehlgeschlagen' }: { error: unknown; onRetry?: () => void; title?: string }) {
  return (
    <EmptyState
      icon={CloudOff}
      title={title}
      text={errorMessage(error)}
      action={
        onRetry ? (
          <Button variant="outline" action="secondary" className="rounded-xl border-outline-300 self-center" onPress={onRetry} accessibilityLabel="Erneut versuchen">
            <ButtonText className="text-typography-900">Erneut versuchen</ButtonText>
          </Button>
        ) : undefined
      }
    />
  );
}

export type { LucideIcon };
