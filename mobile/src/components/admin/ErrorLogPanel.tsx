import React, { useState } from 'react';
import { Bug, ChevronDown, ChevronUp, RefreshCw, Trash2 } from 'lucide-react-native';
import { ActionButton } from '../buttons';
import { Tag } from '../badges';
import { ConfirmDialog, useNotify } from '../feedback';
import { EmptyState, Panel } from '../Layout';
import { ErrorState, LoadingList } from '../states';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Pressable } from '../ui/pressable';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { errorMessage } from '../../data/api';
import { useClearClientErrors, useClientErrors } from '../../data/queries';
import { formatDateTime, plural, roleLabel } from '../../domain/format';
import type { ClientErrorEntry, UserRole } from '../../data/types';

const sourceLabel: Record<string, string> = { render: 'Anzeige', unhandled: 'Unbehandelt', api: 'Server', action: 'Aktion' };

/**
 * Fehlerprotokoll für Admins (README, Abschnitt 5 „Fehlerprotokoll“): technische Fehler aus der App,
 * neueste zuerst, mit Details zum Aufklappen. Aufbewahrung 30 Tage bzw. 2000 Einträge.
 */
export function ErrorLogPanel() {
  const errors = useClientErrors();
  const clear = useClearClientErrors();
  const notify = useNotify();
  const [confirm, setConfirm] = useState(false);
  return (
    <VStack className="gap-3">
      <HStack className="items-center gap-2 flex-wrap">
        <Text className="flex-1 text-typography-600 min-w-[200px]">
          Technische Fehler aus der App, ohne Eingaben, Tokens oder Dateipfade. Einträge werden nach 30 Tagen gelöscht.
        </Text>
        <ActionButton label="Aktualisieren" icon={RefreshCw} variant="secondary" size="md" onPress={() => errors.refetch()} busy={errors.isRefetching} />
        <ActionButton label="Leeren" icon={Trash2} variant="secondary" size="md" onPress={() => setConfirm(true)} disabled={!errors.data?.length} />
      </HStack>
      {errors.isPending ? (
        <LoadingList rows={3} />
      ) : errors.isError ? (
        <ErrorState error={errors.error} onRetry={() => errors.refetch()} />
      ) : errors.data.length === 0 ? (
        <EmptyState icon={Bug} title="Keine Fehler gemeldet" text="Sobald in der App etwas schiefgeht, steht es hier." />
      ) : (
        <Panel className="p-2 gap-0">
          <Text size="sm" className="px-2 py-1 text-typography-500">{plural(errors.data.length, 'Eintrag', 'Einträge')}</Text>
          {errors.data.map((e) => (
            <ErrorRow key={e.id} entry={e} />
          ))}
        </Panel>
      )}
      <ConfirmDialog
        isOpen={confirm}
        title="Fehlerprotokoll leeren?"
        message="Alle Einträge werden gelöscht. Das lässt sich nicht rückgängig machen."
        confirmLabel="Leeren"
        destructive
        onConfirm={async () => {
          try {
            await clear.mutateAsync();
            notify('success', 'Fehlerprotokoll geleert');
          } catch (e) {
            notify('error', 'Nicht geleert', errorMessage(e));
          }
        }}
        onClose={() => setConfirm(false)}
      />
    </VStack>
  );
}

function ErrorRow({ entry: e }: { entry: ClientErrorEntry }) {
  const [open, setOpen] = useState(false);
  const who = e.userName ? `${e.userName} (${roleLabel[e.role as UserRole] ?? e.role})` : 'unbekannt';
  return (
    <VStack className="border-b border-outline-100">
      <Pressable
        onPress={() => setOpen((o) => !o)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={`${e.name}: ${e.message}, ${formatDateTime(e.at)}, ${who}`}
        className="min-h-14 px-2 py-3 flex-row items-start gap-3 data-[hover=true]:bg-background-50"
      >
        <VStack className="flex-1 gap-1">
          <HStack className="items-center gap-2 flex-wrap">
            <Tag label={sourceLabel[e.source] ?? e.source} tone={e.fatal ? 'danger' : 'neutral'} />
            {e.status !== null && <Tag label={`HTTP ${e.status}`} tone="warning" />}
            <Text bold size="sm" className="text-typography-900">{e.name}</Text>
          </HStack>
          <Text size="sm" className="text-typography-800" numberOfLines={open ? undefined : 2}>{e.message}</Text>
          <Text size="xs" className="text-typography-500">
            {formatDateTime(e.at)} · {who}
            {e.platform ? ` · ${e.platform}` : ''}
            {e.appVersion ? ` ${e.appVersion}` : ''}
          </Text>
        </VStack>
        <Icon as={open ? ChevronUp : ChevronDown} size="md" className="text-typography-400 mt-1" />
      </Pressable>
      {open && (
        <VStack className="px-2 pb-3 gap-2">
          {!!e.action && <Text size="sm" className="text-typography-700">Aktion: {e.action}</Text>}
          {!!e.stack && (
            <Text size="xs" selectable className="font-mono text-typography-700 bg-background-50 rounded-lg p-2">{e.stack}</Text>
          )}
          {!!e.componentStack && (
            <Text size="xs" selectable className="font-mono text-typography-600 bg-background-50 rounded-lg p-2">{e.componentStack}</Text>
          )}
          {!e.stack && !e.componentStack && !e.action && <Text size="sm" className="text-typography-500">Keine weiteren Details.</Text>}
        </VStack>
      )}
    </VStack>
  );
}
