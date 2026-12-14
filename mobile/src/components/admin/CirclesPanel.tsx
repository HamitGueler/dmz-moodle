import React, { useDeferredValue, useState } from 'react';
import { ArrowLeftRight, Check, ChevronRight, Pencil, Plus, Search, Trash2, UserMinus, UserPlus, UsersRound, X } from 'lucide-react-native';
import { ActionButton, IconButton } from '../buttons';
import { Tag } from '../badges';
import { ConfirmDialog, useNotify } from '../feedback';
import { SelectField, TextField } from '../fields';
import { Banner, EmptyState, Panel } from '../Layout';
import { ErrorState, LoadingList } from '../states';
import { Avatar, AvatarFallbackText } from '../ui/avatar';
import { Heading } from '../ui/heading';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Input, InputField, InputIcon, InputSlot } from '../ui/input';
import { Pressable } from '../ui/pressable';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { useUser } from '../../auth/session';
import { errorMessage } from '../../data/api';
import { useCircleActions, useCircleMembers, useCircleOverview, useUserSuggestions } from '../../data/queries';
import type { CircleMember, CircleOverview, UserSuggestion } from '../../data/types';
import { plural, roleLabel } from '../../domain/format';
import { canManageCircles } from '../../domain/rules';
import { circleNameError } from '../../domain/validation';
import { useIsWide } from '../../theme/useLayout';

/**
 * Kreise der Gemeinschaft (README, Abschnitt 5 „Kreise“) als Liste und Detail:
 * links alle Kreise mit Mitgliederzahl und offenen Bestätigungen, rechts der gewählte Kreis
 * (/verwaltung/kreise/{id}) mit „Wartet auf Bestätigung“, „Person hinzufügen“ (Suche mit Vorschlägen)
 * und Mitgliederliste. Lehrkräfte und Admins sehen dieselbe Ansicht; nur Admins legen Kreise an,
 * benennen sie um oder löschen sie. Am Handy zuerst die Liste, dann der Kreis auf eigener Seite.
 */
export function CirclesPanel({ selectedId, onSelect }: { selectedId?: string; onSelect: (id: string) => void }) {
  const me = useUser();
  const admin = canManageCircles(me.role);
  const wide = useIsWide();
  const overview = useCircleOverview();
  const [creating, setCreating] = useState(false);
  const circles = overview.data ?? [];
  // Breit: ohne Auswahl den ersten Kreis mit offenen Bestätigungen (sonst den ersten) zeigen.
  const current = circles.find((c) => c.id === selectedId) ?? (wide ? (circles.find((c) => c.pendingCount > 0) ?? circles[0]) : undefined);

  if (overview.isPending) return <LoadingList rows={3} label="Kreise werden geladen" />;
  if (overview.isError) return <ErrorState error={overview.error} onRetry={() => overview.refetch()} />;
  if (selectedId && !circles.some((c) => c.id === selectedId))
    return <EmptyState icon={UsersRound} title="Kreis nicht gefunden" text="Vielleicht wurde er gelöscht. Wähle einen Kreis aus der Liste." />;

  const list = (
    <VStack className="gap-2 w-full" style={wide ? { width: 300 } : undefined}>
      <HStack className="items-center justify-between min-h-12">
        <Text bold size="sm" className="text-typography-900">{plural(circles.length, 'Kreis', 'Kreise')}</Text>
        {admin && !creating && <ActionButton label="Neuer Kreis" icon={Plus} size="sm" variant="secondary" onPress={() => setCreating(true)} />}
      </HStack>
      {creating && <CreateCircleCard onDone={(id) => { setCreating(false); if (id) onSelect(id); }} />}
      {circles.length === 0 ? (
        <EmptyState icon={UsersRound} title="Noch keine Kreise" text={admin ? 'Lege den ersten Kreis an, z. B. Brüderkreis oder Schwesternkreis.' : 'Die Verwaltung legt Kreise an.'} />
      ) : (
        <Panel className="p-1 gap-0.5">
          {circles.map((c) => (
            <CircleListItem key={c.id} circle={c} active={c.id === current?.id} onPress={() => onSelect(c.id)} />
          ))}
        </Panel>
      )}
    </VStack>
  );

  if (!wide) return current ? <CircleDetail circle={current} circles={circles} admin={admin} /> : list;
  return (
    <HStack className="gap-6 items-start">
      {list}
      <VStack className="flex-1">{current ? <CircleDetail circle={current} circles={circles} admin={admin} /> : null}</VStack>
    </HStack>
  );
}

function CircleListItem({ circle, active, onPress }: { circle: CircleOverview; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      accessibilityLabel={`${circle.name}, ${plural(circle.memberCount, 'Mitglied', 'Mitglieder')}${circle.pendingCount ? `, ${circle.pendingCount} warten` : ''}`}
      className={`min-h-12 flex-row items-center gap-3 px-3 py-2 rounded-lg ${active ? 'bg-tertiary-100' : 'data-[hover=true]:bg-secondary-50'} data-[focus-visible=true]:border-2 data-[focus-visible=true]:border-primary-500`}
    >
      <VStack className="flex-1">
        <Text size="sm" className={active ? 'text-primary-500 font-semibold' : 'text-typography-900 font-medium'} numberOfLines={1}>{circle.name}</Text>
        <Text size="xs" className="text-typography-500">
          {plural(circle.memberCount, 'Mitglied', 'Mitglieder')} · {plural(circle.courseCount, 'Kurs', 'Kurse')}
        </Text>
      </VStack>
      {circle.pendingCount > 0 && <Tag label={`${circle.pendingCount} warten`} tone="warning" />}
      <Icon as={ChevronRight} size="sm" className="text-typography-400" />
    </Pressable>
  );
}

function CircleDetail({ circle, circles, admin }: { circle: CircleOverview; circles: CircleOverview[]; admin: boolean }) {
  const members = useCircleMembers(circle.id);
  const [filter, setFilter] = useState('');
  const [editing, setEditing] = useState(false);
  const all = members.data ?? [];
  const pending = all.filter((m) => m.status === 'Pending');
  const confirmed = all.filter((m) => m.status !== 'Pending');
  const f = filter.trim().toLowerCase();
  const shown = f ? confirmed.filter((m) => m.displayName.toLowerCase().includes(f) || m.username.includes(f)) : confirmed;

  return (
    <VStack className="gap-4 w-full">
      {editing ? (
        <EditCircleCard circle={circle} onDone={() => setEditing(false)} />
      ) : (
        <HStack className="items-start gap-3">
          <VStack className="flex-1 gap-0.5">
            <Heading size="lg" className="text-typography-900">{circle.name}</Heading>
            <Text size="sm" className="text-typography-500">
              {[circle.description, plural(circle.memberCount, 'Mitglied', 'Mitglieder'), plural(circle.courseCount, 'Kurs', 'Kurse')].filter(Boolean).join(' · ')}
            </Text>
          </VStack>
          {admin && (
            <HStack className="gap-1">
              <IconButton icon={Pencil} label={`${circle.name} umbenennen`} onPress={() => setEditing(true)} />
              <DeleteCircleButton circle={circle} />
            </HStack>
          )}
        </HStack>
      )}

      {pending.length > 0 && (
        <Panel className="p-3 gap-1 border-warning-300">
          <Text bold size="sm" className="text-typography-900 px-1">Wartet auf Bestätigung ({pending.length})</Text>
          <Text size="xs" className="text-typography-500 px-1 pb-1">Diese Personen haben den Kreis bei der Registrierung gewählt. Erst nach der Bestätigung sehen sie seine Kurse.</Text>
          {pending.map((m) => (
            <PendingRow key={m.userId} circle={circle} member={m} />
          ))}
        </Panel>
      )}

      <AddPersonCard circle={circle} />

      <VStack className="gap-2">
        <HStack className="items-center gap-3 flex-wrap">
          <Text bold size="sm" className="flex-1 text-typography-900">Mitglieder ({confirmed.length})</Text>
          {confirmed.length > 6 && (
            <Input variant="outline" size="md" className="w-64 bg-background-0 rounded-lg border-outline-200 h-10">
              <InputSlot className="pl-3">
                <InputIcon as={Search} className="text-typography-400" />
              </InputSlot>
              <InputField value={filter} onChangeText={setFilter} placeholder="Mitglieder filtern" accessibilityLabel={`Mitglieder von ${circle.name} filtern`} autoCapitalize="none" autoCorrect={false} />
            </Input>
          )}
        </HStack>
        {members.isPending ? (
          <LoadingList rows={2} />
        ) : members.isError ? (
          <ErrorState error={members.error} onRetry={() => members.refetch()} />
        ) : shown.length === 0 ? (
          <Panel className="p-4">
            <Text size="sm" className="text-typography-500">{f ? `Niemand passt zu „${filter.trim()}“.` : 'Noch niemand in diesem Kreis. Füge oben Personen hinzu.'}</Text>
          </Panel>
        ) : (
          <Panel className="p-1 gap-0">
            {shown.map((m) => (
              <MemberRow key={m.userId} circle={circle} circles={circles} member={m} />
            ))}
          </Panel>
        )}
      </VStack>
    </VStack>
  );
}

function useRun() {
  const notify = useNotify();
  return async (action: Promise<unknown>, success: string) => {
    try {
      await action;
      notify('success', success);
    } catch (e) {
      notify('error', 'Nicht möglich', errorMessage(e));
    }
  };
}

function PersonLine({ name, username, role, extra }: { name: string; username: string; role: CircleMember['role']; extra?: string }) {
  return (
    <HStack className="flex-1 items-center gap-3 min-w-[180px]">
      <Avatar size="xs" className="bg-primary-500">
        <AvatarFallbackText className="text-typography-0">{name}</AvatarFallbackText>
      </Avatar>
      <VStack className="flex-1">
        <HStack className="items-center gap-2 flex-wrap">
          <Text size="sm" bold className="text-typography-900">{name}</Text>
          {role !== 'Student' && <Tag label={roleLabel[role]} />}
        </HStack>
        <Text size="xs" className="text-typography-500">@{username}{extra ? ` · ${extra}` : ''}</Text>
      </VStack>
    </HStack>
  );
}

function PendingRow({ circle, member }: { circle: CircleOverview; member: CircleMember }) {
  const { confirm, removeMember } = useCircleActions();
  const run = useRun();
  return (
    <HStack className="items-center gap-2 px-1 py-1 flex-wrap">
      <PersonLine name={member.displayName} username={member.username} role={member.role} />
      <HStack className="gap-2">
        <ActionButton label="Bestätigen" icon={Check} size="sm" onPress={() => void run(confirm.mutateAsync({ circleId: circle.id, userId: member.userId }), `${member.displayName} bestätigt`)} />
        <ActionButton label="Ablehnen" icon={X} size="sm" variant="secondary" onPress={() => void run(removeMember.mutateAsync({ circleId: circle.id, userId: member.userId }), 'Wahl abgelehnt')} />
      </HStack>
    </HStack>
  );
}

/** Person per Name suchen und direkt hinzufügen; zeigt, ob sie schon in einem anderen Kreis ist. */
function AddPersonCard({ circle }: { circle: CircleOverview }) {
  const { assign } = useCircleActions();
  const run = useRun();
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query.trim());
  const suggestions = useUserSuggestions(deferred);
  const add = (s: UserSuggestion) =>
    void run(
      assign.mutateAsync({ circleId: circle.id, username: s.username }).then(() => setQuery('')),
      s.circleId && s.circleId !== circle.id ? `${s.displayName} wechselt in ${circle.name}` : `${s.displayName} ist jetzt im ${circle.name}`,
    );
  const hits = deferred.length >= 2 ? (suggestions.data ?? []) : [];
  return (
    <Panel className="p-3 gap-2">
      <HStack className="items-center gap-2 px-1">
        <Icon as={UserPlus} size="sm" className="text-secondary-900" />
        <Text bold size="sm" className="text-typography-900">Person hinzufügen</Text>
      </HStack>
      <Input variant="outline" size="md" className="bg-background-0 rounded-lg border-outline-200 h-11">
        <InputSlot className="pl-3">
          <InputIcon as={Search} className="text-typography-400" />
        </InputSlot>
        <InputField value={query} onChangeText={setQuery} placeholder="Name oder Benutzername eingeben" accessibilityLabel={`Person für ${circle.name} suchen`} autoCapitalize="none" autoCorrect={false} />
      </Input>
      {deferred.length >= 2 && suggestions.isError && <Banner tone="danger">{errorMessage(suggestions.error)}</Banner>}
      {deferred.length >= 2 && !suggestions.isPending && hits.length === 0 && !suggestions.isError && (
        <Text size="sm" className="text-typography-500 px-1">Niemand gefunden. Konten legt die Verwaltung unter „Konten“ an.</Text>
      )}
      {hits.length > 0 && (
        <VStack accessibilityRole="list" accessibilityLabel="Vorschläge">
          {hits.slice(0, 6).map((s) => {
            const here = s.circleId === circle.id;
            const extra = here ? (s.circleStatus === 'Pending' ? 'wartet auf Bestätigung' : 'schon in diesem Kreis') : s.circleName ? `jetzt im ${s.circleName}` : 'noch in keinem Kreis';
            return (
              <HStack key={s.id} className="items-center gap-2 px-1 py-1 border-t border-outline-100 flex-wrap">
                <PersonLine name={s.displayName} username={s.username} role={s.role} extra={extra} />
                {!(here && s.circleStatus === 'Confirmed') && (
                  <ActionButton
                    label={here ? 'Bestätigen' : s.circleId ? 'Hierher verschieben' : 'Hinzufügen'}
                    icon={here ? Check : s.circleId ? ArrowLeftRight : Plus}
                    size="sm"
                    variant={s.circleId && !here ? 'secondary' : 'primary'}
                    busy={assign.isPending}
                    onPress={() => add(s)}
                  />
                )}
              </HStack>
            );
          })}
        </VStack>
      )}
      <Text size="xs" className="text-typography-500 px-1">Hinzugefügte Personen gelten sofort als bestätigt. Wer schon in einem anderen Kreis ist, wechselt hierher.</Text>
    </Panel>
  );
}

function MemberRow({ circle, circles, member }: { circle: CircleOverview; circles: CircleOverview[]; member: CircleMember }) {
  const { assign, removeMember } = useCircleActions();
  const run = useRun();
  const [moving, setMoving] = useState(false);
  const others = circles.filter((c) => c.id !== circle.id);
  return (
    <VStack className="px-2 py-1.5 border-b border-outline-100">
      <HStack className="items-center gap-1 flex-wrap">
        <PersonLine name={member.displayName} username={member.username} role={member.role} />
        {others.length > 0 && <IconButton icon={ArrowLeftRight} label={`${member.displayName} in anderen Kreis verschieben`} onPress={() => setMoving((m) => !m)} />}
        <IconButton icon={UserMinus} tone="danger" label={`${member.displayName} aus dem Kreis nehmen`} onPress={() => void run(removeMember.mutateAsync({ circleId: circle.id, userId: member.userId }), 'Aus dem Kreis genommen')} />
      </HStack>
      {moving && (
        <HStack className="items-end gap-2 pl-9 pb-1 flex-wrap">
          <VStack className="flex-1 min-w-[200px]">
            <SelectField
              label={`${member.displayName} verschieben nach`}
              value=""
              onChange={(target) => {
                const to = others.find((c) => c.id === target);
                if (!to) return;
                setMoving(false);
                void run(assign.mutateAsync({ circleId: to.id, username: member.username }), `${member.displayName} ist jetzt im ${to.name}`);
              }}
              options={[{ value: '', label: 'Kreis wählen' }, ...others.map((c) => ({ value: c.id, label: c.name }))]}
            />
          </VStack>
          <ActionButton label="Abbrechen" size="sm" variant="ghost" onPress={() => setMoving(false)} />
        </HStack>
      )}
    </VStack>
  );
}

function EditCircleCard({ circle, onDone }: { circle: CircleOverview; onDone: () => void }) {
  const { update } = useCircleActions();
  const notify = useNotify();
  const [name, setName] = useState(circle.name);
  const [description, setDescription] = useState(circle.description);
  const [error, setError] = useState<string | undefined>();
  const save = async () => {
    const e = circleNameError(name);
    setError(e);
    if (e) return;
    try {
      await update.mutateAsync({ id: circle.id, name: name.trim(), description: description.trim() });
      notify('success', 'Kreis gespeichert');
      onDone();
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Panel className="p-4 gap-3">
      <TextField label="Name des Kreises" value={name} onChangeText={setName} error={error} />
      <TextField label="Beschreibung" value={description} onChangeText={setDescription} hint="z. B. Altersgruppe oder Treffpunkt" />
      <HStack className="gap-2">
        <ActionButton label="Speichern" size="sm" onPress={save} busy={update.isPending} />
        <ActionButton label="Abbrechen" size="sm" variant="secondary" onPress={onDone} />
      </HStack>
    </Panel>
  );
}

function DeleteCircleButton({ circle }: { circle: CircleOverview }) {
  const { remove } = useCircleActions();
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const blocked = circle.memberCount + circle.pendingCount + circle.courseCount > 0;
  return (
    <>
      <IconButton icon={Trash2} label={`${circle.name} löschen`} tone="danger" onPress={() => setOpen(true)} />
      <ConfirmDialog
        isOpen={open}
        title={`${circle.name} löschen?`}
        message={blocked ? 'Der Kreis hat noch Mitglieder oder Kurse. Bitte zuerst alle verschieben, dann löschen.' : 'Der Kreis wird endgültig entfernt.'}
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
        onClose={() => setOpen(false)}
      />
    </>
  );
}

function CreateCircleCard({ onDone }: { onDone: (id?: string) => void }) {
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
      const c = await create.mutateAsync({ name: name.trim(), description: description.trim() });
      notify('success', 'Kreis angelegt');
      onDone(c.id);
    } catch (err) {
      setError(errorMessage(err));
    }
  };
  return (
    <Panel className="p-3 gap-3">
      <TextField label="Name" value={name} onChangeText={setName} error={error} placeholder="z. B. Aktiver Brüderkreis 2" />
      <TextField label="Beschreibung (optional)" value={description} onChangeText={setDescription} placeholder="z. B. Brüder von 20 bis 30 Jahren" />
      <HStack className="gap-2">
        <ActionButton label="Kreis anlegen" icon={Plus} size="sm" onPress={submit} busy={create.isPending} />
        <ActionButton label="Abbrechen" size="sm" variant="secondary" onPress={() => onDone()} />
      </HStack>
    </Panel>
  );
}
