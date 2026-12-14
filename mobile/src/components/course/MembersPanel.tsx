import React, { useDeferredValue, useState } from 'react';
import { Platform, Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Linking from 'expo-linking';
import { Copy, KeyRound, LogOut, RefreshCw, Share2, UserMinus, UserPlus, Users } from 'lucide-react-native';
import { ActionButton, IconButton } from '../buttons';
import { Tag } from '../badges';
import { ConfirmDialog, useNotify } from '../feedback';
import { SelectField, TextField } from '../fields';
import { Banner, EmptyState, Panel, SectionHeader } from '../Layout';
import { ErrorState, LoadingList } from '../states';
import { Avatar, AvatarFallbackText } from '../ui/avatar';
import { Heading } from '../ui/heading';
import { Icon } from '../ui/icon';
import { Pressable } from '../ui/pressable';
import { HStack } from '../ui/hstack';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { errorMessage } from '../../data/api';
import type { CourseDetail, CourseRole, Member, UserSuggestion } from '../../data/types';
import { useMembers, useUserSuggestions, type useCourseActions } from '../../data/queries';
import { courseRoleLabel, formatDate, roleLabel } from '../../domain/format';
import { formatEnrollmentKey } from '../../domain/validation';

type Actions = ReturnType<typeof useCourseActions>;

/**
 * Teilnehmende und Einschreibung. Verwaltende sehen alle Teilnehmenden, den Kursschlüssel und
 * können Personen hinzufügen oder entfernen. Schüler sehen nur die Lehrkräfte und sich selbst
 * (Datenschutz, README Abschnitt 9) und können den Kurs verlassen.
 */
export function MembersPanel({ course, actions, currentUserId, onLeft }: { course: CourseDetail; actions: Actions; currentUserId: string; onLeft: () => void }) {
  const members = useMembers(course.id);
  const notify = useNotify();
  const manage = course.permissions.canManage;
  const [toRemove, setToRemove] = useState<Member | null>(null);
  const [leaving, setLeaving] = useState(false);

  const run = async (fn: () => Promise<unknown>, success: string) => {
    try {
      await fn();
      notify('success', success);
      return true;
    } catch (e) {
      notify('error', 'Nicht möglich', errorMessage(e));
      return false;
    }
  };

  const teachers = members.data?.filter((m) => m.role === 'Teacher') ?? [];
  const students = members.data?.filter((m) => m.role === 'Student') ?? [];

  return (
    <VStack className="gap-4">
      {manage && <EnrollmentCard course={course} actions={actions} />}
      {manage && course.permissions.canEditContent && <AddMemberForm actions={actions} memberIds={members.data?.map((m) => m.userId) ?? []} />}

      {members.isPending ? (
        <LoadingList rows={2} />
      ) : members.isError ? (
        <ErrorState error={members.error} onRetry={() => members.refetch()} />
      ) : (
        <>
          <SectionHeader title={`Kursleitung (${teachers.length})`} />
          <Panel className="p-2 gap-0">
            {teachers.map((m) => (
              <MemberRow key={m.userId} member={m} canRemove={manage && teachers.length > 1} onRemove={() => setToRemove(m)} />
            ))}
          </Panel>
          {manage ? (
            <>
              <SectionHeader title={`Teilnehmende (${students.length})`} />
              {students.length === 0 ? (
                <EmptyState icon={Users} title="Noch niemand eingeschrieben" text="Teile den Kursschlüssel oder füge Personen über ihren Benutzernamen hinzu." />
              ) : (
                <Panel className="p-2 gap-0">
                  {students.map((m) => (
                    <MemberRow key={m.userId} member={m} canRemove={course.permissions.canEditContent} onRemove={() => setToRemove(m)} />
                  ))}
                </Panel>
              )}
            </>
          ) : (
            course.myRole === 'Student' && (
              <VStack className="gap-2">
                <Text size="sm" className="text-typography-500">Aus Datenschutzgründen siehst du nur die Kursleitung.</Text>
                <ActionButton label="Kurs verlassen" icon={LogOut} variant="danger" onPress={() => setLeaving(true)} className="self-start" />
              </VStack>
            )
          )}
        </>
      )}

      <ConfirmDialog
        isOpen={!!toRemove}
        title="Aus dem Kurs entfernen?"
        message={`${toRemove?.displayName ?? ''} verliert den Zugriff auf diesen Kurs.`}
        confirmLabel="Entfernen"
        destructive
        onConfirm={() => toRemove && run(() => actions.removeMember.mutateAsync(toRemove.userId), 'Entfernt')}
        onClose={() => setToRemove(null)}
      />
      <ConfirmDialog
        isOpen={leaving}
        title="Kurs verlassen?"
        message="Du kannst später mit dem Kursschlüssel wieder beitreten."
        confirmLabel="Verlassen"
        destructive
        onConfirm={async () => {
          if (await run(() => actions.removeMember.mutateAsync(currentUserId), 'Kurs verlassen')) onLeft();
        }}
        onClose={() => setLeaving(false)}
      />
    </VStack>
  );
}

function MemberRow({ member, canRemove, onRemove }: { member: Member; canRemove: boolean; onRemove: () => void }) {
  return (
    <HStack className="items-center gap-3 px-2 py-2 min-h-14">
      <Avatar size="sm" className={member.role === 'Teacher' ? 'bg-primary-500' : 'bg-secondary-900'}>
        <AvatarFallbackText className="text-typography-0">{member.displayName}</AvatarFallbackText>
      </Avatar>
      <VStack className="flex-1">
        <Text bold className="text-typography-900" numberOfLines={1}>{member.displayName}</Text>
        <Text size="xs" className="text-typography-500" numberOfLines={1}>
          @{member.username} · seit {formatDate(member.joinedAt)}
        </Text>
      </VStack>
      {member.role === 'Teacher' && <Tag label={courseRoleLabel.Teacher} tone="accent" />}
      {canRemove && <IconButton icon={UserMinus} tone="danger" label={`${member.displayName} entfernen`} onPress={onRemove} />}
    </HStack>
  );
}

function EnrollmentCard({ course, actions }: { course: CourseDetail; actions: Actions }) {
  const notify = useNotify();
  const key = course.enrollmentKey;
  const link = key ? Linking.createURL('/kurse/beitreten', { queryParams: { schluessel: key } }) : '';

  const copy = async () => {
    await Clipboard.setStringAsync(formatEnrollmentKey(key!));
    notify('success', 'Kursschlüssel kopiert');
  };
  const share = async () => {
    const message = `Tritt dem Kurs „${course.title}“ in DMZ Moodle bei: Schlüssel ${formatEnrollmentKey(key!)}\n${link}`;
    if (Platform.OS === 'web') {
      await Clipboard.setStringAsync(message);
      notify('success', 'Einladung kopiert', 'Text mit Link und Schlüssel liegt in der Zwischenablage.');
    } else {
      await Share.share({ message });
    }
  };
  const generate = async () => {
    try {
      await actions.newKey.mutateAsync();
      notify('success', key ? 'Neuer Schlüssel erstellt' : 'Selbsteinschreibung eingeschaltet');
    } catch (e) {
      notify('error', 'Nicht möglich', errorMessage(e));
    }
  };

  return (
    <Panel className="p-5 gap-3">
      <HStack className="items-center gap-2">
        <KeyRound size={20} color="#A8884A" />
        <Heading size="sm">Kursschlüssel</Heading>
      </HStack>
      {key ? (
        <>
          <HStack className="items-center gap-3 flex-wrap">
            <Text bold className="text-3xl tracking-widest text-primary-500" selectable accessibilityLabel={`Kursschlüssel ${key.split('').join(' ')}`}>
              {formatEnrollmentKey(key)}
            </Text>
            <IconButton icon={Copy} label="Kursschlüssel kopieren" onPress={copy} />
          </HStack>
          {course.status !== 'Published' && <Banner tone="warning">Der Schlüssel funktioniert erst, wenn der Kurs veröffentlicht ist.</Banner>}
          <HStack className="gap-2 flex-wrap">
            <ActionButton label="Einladung teilen" icon={Share2} size="md" onPress={share} />
            {course.permissions.canEditContent && <ActionButton label="Neuer Schlüssel" icon={RefreshCw} size="md" variant="secondary" onPress={generate} busy={actions.newKey.isPending} />}
            <ActionButton
              label="Ausschalten"
              size="md"
              variant="ghost"
              onPress={async () => {
                try {
                  await actions.disableKey.mutateAsync();
                  notify('info', 'Selbsteinschreibung ausgeschaltet');
                } catch (e) {
                  notify('error', 'Nicht möglich', errorMessage(e));
                }
              }}
            />
          </HStack>
        </>
      ) : (
        <>
          <Text size="sm" className="text-typography-600">Mit einem Kursschlüssel können sich Schülerinnen und Schüler selbst einschreiben.</Text>
          {course.permissions.canEditContent && <ActionButton label="Kursschlüssel erstellen" icon={KeyRound} size="md" onPress={generate} busy={actions.newKey.isPending} className="self-start" />}
        </>
      )}
    </Panel>
  );
}

function AddMemberForm({ actions, memberIds }: { actions: Actions; memberIds: string[] }) {
  const notify = useNotify();
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<UserSuggestion | null>(null);
  const [role, setRole] = useState<CourseRole>('Student');
  const [error, setError] = useState<string>();
  // Vorschläge beim Tippen (ab 2 Zeichen); die alte Liste bleibt stehen, bis die neue da ist.
  const deferred = useDeferredValue(query);
  const suggestions = useUserSuggestions(picked ? '' : deferred);
  const showSuggestions = !picked && query.trim().length >= 2;

  const pick = (u: UserSuggestion) => {
    setPicked(u);
    setQuery(u.displayName);
    setError(undefined);
    if (u.role !== 'Student' && role === 'Student') setRole('Student');
  };
  const submit = async () => {
    const username = picked?.username ?? query.trim();
    if (!username) {
      setError('Bitte einen Namen eingeben und eine Person aus den Vorschlägen wählen.');
      return;
    }
    setError(undefined);
    try {
      const m = await actions.addMember.mutateAsync({ username, role });
      setQuery('');
      setPicked(null);
      notify('success', `${m.displayName} hinzugefügt`);
    } catch (e) {
      setError(errorMessage(e));
    }
  };
  return (
    <Panel className="p-5 gap-3">
      <HStack className="items-center gap-2">
        <Icon as={UserPlus} size="md" className="text-typography-500" />
        <Heading size="sm">Person hinzufügen</Heading>
      </HStack>
      <TextField
        label="Name oder Benutzername"
        value={query}
        onChangeText={(v) => {
          setQuery(v);
          setPicked(null);
        }}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="z. B. Ahmed"
        hint={picked ? `Ausgewählt: ${picked.displayName} (@${picked.username})` : 'Tippe die ersten Buchstaben, dann einen Vorschlag wählen.'}
        error={error}
        onSubmitEditing={submit}
      />
      {showSuggestions && (
        <VStack className="gap-1" accessibilityRole="list" accessibilityLabel="Vorschläge" accessibilityLiveRegion="polite">
          {suggestions.isError ? (
            <Text size="sm" className="text-error-600">Vorschläge konnten nicht geladen werden: {errorMessage(suggestions.error)}</Text>
          ) : suggestions.data === undefined ? (
            <Text size="sm" className="text-typography-500">Suche …</Text>
          ) : suggestions.data.length === 0 ? (
            <Text size="sm" className="text-typography-500">Keine passende Person gefunden.</Text>
          ) : (
            suggestions.data.slice(0, 6).map((u) => {
              const already = memberIds.includes(u.id);
              return (
                <Pressable
                  key={u.id}
                  onPress={() => pick(u)}
                  disabled={already}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: already }}
                  accessibilityLabel={`${u.displayName}, @${u.username}${already ? ', schon im Kurs' : ''}`}
                  className={`min-h-12 px-3 py-2 rounded-xl flex-row items-center gap-3 border border-outline-100 ${already ? 'opacity-60' : 'data-[hover=true]:bg-background-50'} data-[focus-visible=true]:border-primary-500`}
                >
                  <Avatar size="sm" className="bg-primary-500">
                    <AvatarFallbackText className="text-typography-0">{u.displayName}</AvatarFallbackText>
                  </Avatar>
                  <VStack className="flex-1">
                    <Text bold className="text-typography-900">{u.displayName}</Text>
                    <Text size="sm" className="text-typography-500">@{u.username} · {roleLabel[u.role]}</Text>
                  </VStack>
                  {already && <Tag label="Schon im Kurs" />}
                </Pressable>
              );
            })
          )}
        </VStack>
      )}
      <SelectField
        label="Rolle im Kurs"
        value={role}
        onChange={setRole}
        options={[
          { value: 'Student', label: 'Teilnehmend', description: 'Sieht veröffentlichte Inhalte und macht Aufgaben.' },
          { value: 'Teacher', label: 'Kursleitung', description: 'Darf den Kurs bearbeiten. Nur für Konten mit der Rolle Lehrkraft.' },
        ]}
      />
      <ActionButton label="Hinzufügen" icon={UserPlus} size="md" onPress={submit} busy={actions.addMember.isPending} className="self-start" />
    </Panel>
  );
}
