import React, { useState } from 'react';
import { Check, Pencil, Plus, Trash2, UserPlus, UsersRound, X } from 'lucide-react-native';
import { ActionButton, IconButton } from '../buttons';
import { Tag } from '../badges';
import { ConfirmDialog, useNotify } from '../feedback';
import { TextField } from '../fields';
import { Banner, EmptyState, Panel, SectionHeader } from '../Layout';
import { ErrorState, LoadingList } from '../states';
import { Heading } from '../ui/heading';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { useUser } from '../../auth/session';
import { errorMessage } from '../../data/api';
import { useCircleActions, useCircleMembers, useCircleOverview } from '../../data/queries';
import type { CircleMember, CircleOverview } from '../../data/types';
import { plural, roleLabel } from '../../domain/format';
import { canManageCircles } from '../../domain/rules';
import { circleNameError, usernameError } from '../../domain/validation';
import { useIsWide } from '../../theme/useLayout';

/**
 * Kreise der Gemeinschaft (README, Abschnitt 5 „Kreise“). Admins legen Kreise an, benennen sie um
 * und löschen leere Kreise; Lehrkräfte und Admins bestätigen Kreiswahlen und ordnen Personen zu.
 */
export function CirclesPanel() {
  const me = useUser();
  const admin = canManageCircles(me.role);
  const wide = useIsWide();
  const overview = useCircleOverview();
  const [selected, setSelected] = useState<string | null>(null);
  const circles = overview.data ?? [];
  const current = circles.find((c) => c.id === selected) ?? circles.find((c) => c.pendingCount > 0) ?? circles[0];
  const pending = circles.reduce((n, c) => n + c.pendingCount, 0);

  if (overview.isPending) return <LoadingList rows={3} label="Kreise werden geladen" />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => overview.refetch()} />;

  return (
    <VStack className="gap-4">
      {pending > 0 && (
        <Banner tone="info" title={`${plural(pending, 'Person wartet', 'Personen warten')} auf Bestätigung`}>
          Wer bei der Registrierung oder im Profil einen Kreis wählt, sieht dessen Kurse erst nach eurer Bestätigung.
        </Banner>
      )}
      <HStack className={wide ? 'gap-4 items-start' : 'flex-col gap-4'}>
        <VStack className="flex-1 gap-3 w-full">
          <SectionHeader title="Kreise" />
          {circles.length === 0 ? (
            <EmptyState icon={UsersRound} title="Noch keine Kreise" text={admin ? 'Lege den ersten Kreis an, z. B. Brüderkreis oder Schwesternkreis.' : 'Die Verwaltung legt Kreise an.'} />
          ) : (
            <Panel className="p-2 gap-0">
              {circles.map((c) => (
                <CircleRow key={c.id} circle={c} active={c.id === current?.id} admin={admin} onSelect={() => setSelected(c.id)} />
              ))}
            </Panel>
          )}
          {admin && <CreateCircleCard />}
        </VStack>
        <VStack className="flex-1 gap-3 w-full">{current && <MembersCard circle={current} />}</VStack>
      </HStack>
    </VStack>
  );
}

function CircleRow({ circle, active, admin, onSelect }: { circle: CircleOverview; active: boolean; admin: boolean; onSelect: () => void }) {
  const { update, remove } = useCircleActions();
  const notify = useNotify();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(circle.name);
  const [description, setDescription] = useState(circle.description);
  const [error, setError] = useState<string | undefined>();
  const [confirmDelete, setConfirmDelete] = useState(false);

  const save = async () => {
    const e = circleNameError(name);
    setError(e);
    if (e) return;
    try {
      await update.mutateAsync({ id: circle.id, name: name.trim(), description: description.trim() });
      setEditing(false);
      notify('success', 'Kreis gespeichert');
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (editing)
    return (
      <VStack className="p-3 gap-3 border-b border-outline-100">
        <TextField label="Name" value={name} onChangeText={setName} error={error} />
        <TextField label="Beschreibung" value={description} onChangeText={setDescription} hint="z. B. Altersgruppe oder Treffpunkt" />
        <HStack className="gap-2">
          <ActionButton label="Speichern" size="md" onPress={save} busy={update.isPending} />
          <ActionButton label="Abbrechen" size="md" variant="secondary" onPress={() => setEditing(false)} />
        </HStack>
      </VStack>
    );

  return (
    <HStack className={`items-center gap-2 px-2 py-1 rounded-xl border-b border-outline-100 ${active ? 'bg-secondary-100' : ''}`}>
      <ActionButton label={circle.name} variant="ghost" size="md" onPress={onSelect} className="flex-1 justify-start px-2" />
      <VStack className="items-end">
        <Text size="xs" className="text-typography-600">{plural(circle.memberCount, 'Mitglied', 'Mitglieder')}</Text>
        {circle.pendingCount > 0 && <Tag label={`${circle.pendingCount} offen`} tone="accent" />}
      </VStack>
      {admin && (
        <>
          <IconButton icon={Pencil} label={`${circle.name} umbenennen`} onPress={() => setEditing(true)} />
          <IconButton icon={Trash2} label={`${circle.name} löschen`} tone="danger" onPress={() => setConfirmDelete(true)} />
        </>
      )}
      <ConfirmDialog
        isOpen={confirmDelete}
        title={`${circle.name} löschen?`}
        message={
          circle.memberCount + circle.pendingCount + circle.courseCount > 0
            ? 'Der Kreis hat noch Mitglieder oder Kurse. Bitte zuerst alle verschieben, dann löschen.'
            : 'Der Kreis wird endgültig entfernt.'
        }
        confirmLabel="Löschen"
        destructive
        onConfirm={async () => {
          try {
            await remove.mutateAsync(circle.id);
            notify('success', 'Kreis gelöscht');
          } catch (e) {
            notify('error', 'Nicht gelöscht', errorMessage(e));
          }
        }}
        onClose={() => setConfirmDelete(false)}
      />
    </HStack>
  );
}

function CreateCircleCard() {
  const { create } = useCircleActions();
  const notify = useNotify();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState<string | undefined>();
  const submit = async () => {
    const e = circleNameError(name);
    setError(e);
    if (e) return;
    try {
      await create.mutateAsync({ name: name.trim(), description: description.trim() });
      setName('');
      setDescription('');
      notify('success', 'Kreis angelegt');
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Panel className="p-5 gap-3">
      <Heading size="sm">Neuer Kreis</Heading>
      <TextField label="Name" value={name} onChangeText={setName} error={error} placeholder="z. B. Aktiver Brüderkreis 2" />
      <TextField label="Beschreibung (optional)" value={description} onChangeText={setDescription} placeholder="z. B. Brüder von 20 bis 30 Jahren" />
      <ActionButton label="Kreis anlegen" icon={Plus} size="md" onPress={submit} busy={create.isPending} className="self-start" />
    </Panel>
  );
}

function MembersCard({ circle }: { circle: CircleOverview }) {
  const members = useCircleMembers(circle.id);
  const { assign } = useCircleActions();
  const notify = useNotify();
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | undefined>();
  const add = async () => {
    const e = usernameError(username);
    setError(e);
    if (e) return;
    try {
      const m = await assign.mutateAsync({ circleId: circle.id, username: username.trim().toLowerCase() });
      setUsername('');
      notify('success', `${m.displayName} ist jetzt im ${circle.name}`);
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <>
      <SectionHeader title={`Mitglieder: ${circle.name}`} />
      <Panel className="p-5 gap-3">
        <HStack className="items-end gap-2 flex-wrap">
          <VStack className="flex-1 min-w-[200px]">
            <TextField label="Person hinzufügen" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} placeholder="Benutzername" error={error} hint="Verschiebt die Person auch aus einem anderen Kreis; gilt sofort als bestätigt." />
          </VStack>
          <ActionButton label="Hinzufügen" icon={UserPlus} size="lg" onPress={add} busy={assign.isPending} />
        </HStack>
        {members.isPending ? (
          <LoadingList rows={2} />
        ) : members.isError ? (
          <ErrorState error={members.error} onRetry={() => members.refetch()} />
        ) : members.data.length === 0 ? (
          <Text size="sm" className="text-typography-500">Noch niemand in diesem Kreis.</Text>
        ) : (
          <VStack>
            {members.data.map((m) => (
              <MemberRow key={m.userId} circleId={circle.id} member={m} />
            ))}
          </VStack>
        )}
      </Panel>
    </>
  );
}

function MemberRow({ circleId, member }: { circleId: string; member: CircleMember }) {
  const { confirm, removeMember } = useCircleActions();
  const notify = useNotify();
  const run = async (action: Promise<unknown>, success: string) => {
    try {
      await action;
      notify('success', success);
    } catch (e) {
      notify('error', 'Nicht möglich', errorMessage(e));
    }
  };
  const pending = member.status === 'Pending';
  return (
    <HStack className="items-center gap-2 py-2 border-b border-outline-100">
      <Icon as={UsersRound} size="sm" className="text-typography-500" />
      <VStack className="flex-1">
        <HStack className="items-center gap-2 flex-wrap">
          <Text bold className="text-typography-900">{member.displayName}</Text>
          {pending && <Tag label="Wartet" tone="accent" />}
          {member.role !== 'Student' && <Tag label={roleLabel[member.role]} />}
        </HStack>
        <Text size="xs" className="text-typography-500">@{member.username}</Text>
      </VStack>
      {pending && (
        <IconButton icon={Check} label={`${member.displayName} bestätigen`} onPress={() => void run(confirm.mutateAsync({ circleId, userId: member.userId }), `${member.displayName} bestätigt`)} />
      )}
      <IconButton
        icon={X}
        tone="danger"
        label={pending ? `Wahl von ${member.displayName} ablehnen` : `${member.displayName} aus dem Kreis nehmen`}
        onPress={() => void run(removeMember.mutateAsync({ circleId, userId: member.userId }), pending ? 'Wahl abgelehnt' : 'Aus dem Kreis genommen')}
      />
    </HStack>
  );
}
