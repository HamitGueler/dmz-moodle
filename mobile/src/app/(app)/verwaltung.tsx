import React, { useDeferredValue, useState } from 'react';
import { Redirect } from 'expo-router';
import { KeyRound, RefreshCw, Search, ShieldCheck, UserPlus, Users } from 'lucide-react-native';
import { ActionButton } from '../../components/buttons';
import { Tag } from '../../components/badges';
import { CirclesPanel } from '../../components/admin/CirclesPanel';
import { ErrorLogPanel } from '../../components/admin/ErrorLogPanel';
import { Segmented } from '../../components/Chips';
import { useNotify } from '../../components/feedback';
import { SelectField, TextField } from '../../components/fields';
import { Banner, EmptyState, Panel, Screen, SectionHeader } from '../../components/Layout';
import { ErrorState, LoadingList } from '../../components/states';
import { Avatar, AvatarFallbackText } from '../../components/ui/avatar';
import { Heading } from '../../components/ui/heading';
import { HStack } from '../../components/ui/hstack';
import { Input, InputField, InputIcon, InputSlot } from '../../components/ui/input';
import { Switch } from '../../components/ui/switch';
import { Text } from '../../components/ui/text';
import { VStack } from '../../components/ui/vstack';
import { useUser } from '../../auth/session';
import { errorMessage } from '../../data/api';
import { useCommunityCode, useSetCommunityCode, useUserActions, useUsers } from '../../data/queries';
import type { User, UserRole } from '../../data/types';
import { roleLabel } from '../../domain/format';
import { canAssignCircles } from '../../domain/rules';
import { displayNameError, usernameError } from '../../domain/validation';
import { useIsWide } from '../../theme/useLayout';

const roleOptions: { value: UserRole; label: string; description: string }[] = [
  { value: 'Student', label: 'Schüler·in', description: 'Nimmt an Kursen teil.' },
  { value: 'Teacher', label: 'Lehrkraft', description: 'Legt Kurse an und leitet sie.' },
  { value: 'Admin', label: 'Admin', description: 'Verwaltet Konten, Rollen und alle Kurse.' },
];

/**
 * Verwaltung. Lehrkräfte: Kreise (Mitglieder zuordnen und bestätigen). Admins zusätzlich:
 * Gemeinschaftscode, Konten anlegen, Rollen vergeben, sperren, Fehlerprotokoll.
 */
export default function AdminScreen() {
  const me = useUser();
  const [tab, setTab] = useState<'kreise' | 'konten' | 'fehler'>('kreise');
  if (!canAssignCircles(me.role)) return <Redirect href="/" />;
  const admin = me.role === 'Admin';
  return (
    <Screen title="Verwaltung" subtitle={admin ? 'Kreise, Konten, Zugang und Fehlerprotokoll' : 'Kreise und Mitglieder'}>
      {admin && (
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'kreise', label: 'Kreise' },
            { value: 'konten', label: 'Konten' },
            { value: 'fehler', label: 'Fehlerprotokoll' },
          ]}
        />
      )}
      {admin && tab === 'konten' ? <AccountsPanel /> : admin && tab === 'fehler' ? <ErrorLogPanel /> : <CirclesPanel />}
    </Screen>
  );
}

function AccountsPanel() {
  const me = useUser();
  const wide = useIsWide();
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all');
  const debounced = useDeferredValue(search.trim());
  const users = useUsers({ search: debounced || undefined, role: roleFilter === 'all' ? undefined : roleFilter });
  // Während die neue Trefferliste lädt, bleibt die alte stehen (gedimmt); der Bereich behält eine Mindesthöhe,
  // damit Suchfeld und Seite beim Tippen nicht springen.
  const searching = users.isPlaceholderData || (search.trim() !== debounced);

  return (
    <>
      <HStack className={wide ? 'gap-4 items-start' : 'flex-col gap-4'}>
        <VStack className="flex-1 gap-4 w-full">
          <CommunityCodeCard />
        </VStack>
        <VStack className="flex-1 gap-4 w-full">
          <CreateUserCard />
        </VStack>
      </HStack>

      <SectionHeader title="Konten" />
      <HStack className="gap-3 flex-wrap items-center">
        <Input variant="outline" size="xl" className="flex-1 min-w-[220px] bg-background-0 rounded-xl border-outline-200 h-12">
          <InputSlot className="pl-3">
            <InputIcon as={Search} className="text-typography-400" />
          </InputSlot>
          <InputField value={search} onChangeText={setSearch} placeholder="Name oder Benutzername" accessibilityLabel="Konten durchsuchen" autoCorrect={false} autoCapitalize="none" />
        </Input>
        <HStack style={{ minWidth: 190 }}>
          <SelectField inline label="Rolle filtern" value={roleFilter} onChange={setRoleFilter} options={[{ value: 'all', label: 'Alle Rollen' }, ...roleOptions]} />
        </HStack>
      </HStack>
      <VStack style={{ minHeight: 320 }} accessibilityLiveRegion="polite" testID="konten-liste">
        {users.isPending ? (
          <LoadingList rows={3} />
        ) : users.isError ? (
          <ErrorState error={users.error} onRetry={() => users.refetch()} />
        ) : users.data.items.length === 0 ? (
          <EmptyState icon={Users} title="Keine Konten gefunden" text={debounced ? `Keine Treffer für „${debounced}“.` : undefined} />
        ) : (
          <Panel className="p-2 gap-0" style={{ opacity: searching ? 0.6 : 1 }}>
            {users.data.items.map((u) => (
              <UserRow key={u.id} user={u} isMe={u.id === me.id} />
            ))}
          </Panel>
        )}
      </VStack>
    </>
  );
}

function UserRow({ user, isMe }: { user: User; isMe: boolean }) {
  const { update, resetPassword } = useUserActions();
  const notify = useNotify();
  const wide = useIsWide();
  const [temp, setTemp] = useState<string | null>(null);
  const change = async (input: { role?: UserRole; disabled?: boolean }, success: string) => {
    try {
      await update.mutateAsync({ id: user.id, ...input });
      notify('success', success);
    } catch (e) {
      notify('error', 'Nicht gespeichert', errorMessage(e));
    }
  };
  return (
    <VStack className="px-2 py-3 gap-2 border-b border-outline-100">
      <HStack className={`gap-3 ${wide ? 'items-center' : 'items-start flex-wrap'}`}>
        <HStack className="items-center gap-3 flex-1 min-w-[200px]">
          <Avatar size="sm" className={user.disabled ? 'bg-secondary-700' : 'bg-primary-500'}>
            <AvatarFallbackText className="text-typography-0">{user.displayName}</AvatarFallbackText>
          </Avatar>
          <VStack className="flex-1">
            <HStack className="items-center gap-2 flex-wrap">
              <Text bold className="text-typography-900">{user.displayName}</Text>
              {isMe && <Tag label="Du" tone="accent" />}
              {user.disabled && <Tag label="Gesperrt" />}
              {user.mustChangePassword && <Tag label="Startpasswort" />}
            </HStack>
            <Text size="xs" className="text-typography-500">@{user.username}</Text>
          </VStack>
        </HStack>
        <HStack style={{ width: 170 }}>
          <SelectField inline label={`Rolle von ${user.displayName}`} value={user.role} onChange={(role) => change({ role }, `Rolle: ${roleLabel[role]}`)} options={roleOptions} />
        </HStack>
        <HStack className="items-center gap-2">
          <Text size="sm" className="text-typography-600">Aktiv</Text>
          <Switch
            value={!user.disabled}
            disabled={isMe}
            onValueChange={(active) => change({ disabled: !active }, active ? 'Konto entsperrt' : 'Konto gesperrt')}
            accessibilityLabel={`${user.displayName} aktiv`}
          />
        </HStack>
        <ActionButton
          label="Passwort zurücksetzen"
          size="md"
          variant="ghost"
          onPress={async () => {
            try {
              const r = await resetPassword.mutateAsync(user.id);
              setTemp(r.temporaryPassword);
            } catch (e) {
              notify('error', 'Nicht möglich', errorMessage(e));
            }
          }}
        />
      </HStack>
      {temp && (
        <Banner tone="success" title="Neues Startpasswort">
          {`${temp} – bitte persönlich weitergeben. Es muss beim ersten Anmelden geändert werden.`}
        </Banner>
      )}
    </VStack>
  );
}

function CommunityCodeCard() {
  const code = useCommunityCode();
  const set = useSetCommunityCode();
  const notify = useNotify();
  return (
    <Panel className="p-5 gap-3">
      <HStack className="items-center gap-2">
        <KeyRound size={20} color="#A8884A" />
        <Heading size="sm">Gemeinschaftscode</Heading>
      </HStack>
      <Text size="sm" className="text-typography-600">Mit diesem Code können sich Schülerinnen und Schüler selbst registrieren. Bestehende Konten bleiben beim Wechsel gültig.</Text>
      {code.isPending ? (
        <LoadingList rows={1} />
      ) : code.isError ? (
        <ErrorState error={code.error} onRetry={() => code.refetch()} />
      ) : (
        <HStack className="items-center gap-4 flex-wrap">
          <Text bold className="text-4xl tracking-[8px] text-primary-500" selectable>
            {code.data.code ?? '––––'}
          </Text>
          <ActionButton
            label="Neuen Code erzeugen"
            icon={RefreshCw}
            size="md"
            variant="secondary"
            busy={set.isPending}
            onPress={async () => {
              try {
                await set.mutateAsync(null);
                notify('success', 'Neuer Gemeinschaftscode');
              } catch (e) {
                notify('error', 'Nicht möglich', errorMessage(e));
              }
            }}
          />
        </HStack>
      )}
    </Panel>
  );
}

function CreateUserCard() {
  const { create } = useUserActions();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [role, setRole] = useState<UserRole>('Teacher');
  const [errors, setErrors] = useState<{ username?: string; displayName?: string }>({});
  const [result, setResult] = useState<{ name: string; password: string } | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const submit = async () => {
    const next = { username: usernameError(username), displayName: displayNameError(displayName) };
    setErrors(next);
    if (next.username || next.displayName) return;
    setServerError(null);
    try {
      const r = await create.mutateAsync({ username: username.trim().toLowerCase(), displayName: displayName.trim(), role });
      setResult({ name: r.user.displayName, password: r.temporaryPassword });
      setUsername('');
      setDisplayName('');
    } catch (e) {
      setServerError(errorMessage(e));
    }
  };
  return (
    <Panel className="p-5 gap-3">
      <HStack className="items-center gap-2">
        <ShieldCheck size={20} color="#566670" />
        <Heading size="sm">Konto anlegen</Heading>
      </HStack>
      <TextField label="Name" value={displayName} onChangeText={setDisplayName} error={errors.displayName} placeholder="z. B. Ustadha Maryam" />
      <TextField label="Benutzername" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} error={errors.username} />
      <SelectField label="Rolle" value={role} onChange={setRole} options={roleOptions} />
      {!!serverError && <Banner tone="danger">{serverError}</Banner>}
      {result && (
        <Banner tone="success" title={`Konto für ${result.name} angelegt`}>
          {`Startpasswort: ${result.password} – muss beim ersten Anmelden geändert werden.`}
        </Banner>
      )}
      <ActionButton label="Konto anlegen" icon={UserPlus} size="md" onPress={submit} busy={create.isPending} className="self-start" />
    </Panel>
  );
}
