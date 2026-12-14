import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { KeyRound, LogOut, Moon, UserRound, UsersRound } from 'lucide-react-native';
import { ActionButton } from '../../../components/buttons';
import { ConfirmDialog, useNotify } from '../../../components/feedback';
import { SelectField } from '../../../components/fields';
import { Banner, InfoRow, Panel, Screen, SectionHeader } from '../../../components/Layout';
import { Icon } from '../../../components/ui/icon';
import { Avatar, AvatarFallbackText } from '../../../components/ui/avatar';
import { Heading } from '../../../components/ui/heading';
import { HStack } from '../../../components/ui/hstack';
import { Text } from '../../../components/ui/text';
import { VStack } from '../../../components/ui/vstack';
import { useSession, useUser } from '../../../auth/session';
import { Appearance, useAppearance } from '../../../data/appearance';
import { errorMessage } from '../../../data/api';
import { isPreview } from '../../../data/config';
import { useCircles } from '../../../data/queries';
import { circleStatusLabel, formatDate, roleLabel } from '../../../domain/format';

export default function ProfileScreen() {
  const user = useUser();
  const { logout } = useSession();
  const router = useRouter();
  const { appearance, setAppearance } = useAppearance();
  const [confirmLogout, setConfirmLogout] = useState(false);
  return (
    <Screen title="Profil">
      <Panel className="p-5">
        <HStack className="items-center gap-4">
          <Avatar size="lg" className="bg-primary-500">
            <AvatarFallbackText className="text-typography-0">{user.displayName}</AvatarFallbackText>
          </Avatar>
          <VStack className="flex-1">
            <Heading size="lg">{user.displayName}</Heading>
            <Text className="text-typography-500">@{user.username}</Text>
          </VStack>
        </HStack>
        <VStack className="mt-3 gap-1">
          <InfoRow icon={UserRound} label="Rolle" value={roleLabel[user.role]} />
          <InfoRow label="Mitglied seit" value={formatDate(user.createdAt)} />
        </VStack>
      </Panel>

      <CirclePanel />

      <SectionHeader title="Darstellung" />
      <Panel className="p-5 gap-2">
        <HStack className="items-center gap-2">
          <Moon size={18} color="#566670" />
          <Text bold className="text-typography-900">Erscheinungsbild</Text>
        </HStack>
        <SelectField<Appearance>
          label="Erscheinungsbild"
          value={appearance}
          onChange={setAppearance}
          options={[
            { value: 'system', label: 'Wie das Gerät', description: 'Folgt der Einstellung des Systems.' },
            { value: 'light', label: 'Hell' },
            { value: 'dark', label: 'Dunkel' },
          ]}
        />
      </Panel>

      <SectionHeader title="Sicherheit" />
      <HStack className="gap-3 flex-wrap">
        <ActionButton label="Passwort ändern" icon={KeyRound} variant="secondary" onPress={() => router.push('/profil/passwort')} />
        <ActionButton label="Abmelden" icon={LogOut} variant="danger" onPress={() => setConfirmLogout(true)} />
      </HStack>
      <Text size="xs" className="text-typography-400">
        DMZ Moodle {isPreview ? '· Vorschau ohne Server' : ''} · Deine Daten werden nur für den Unterricht genutzt.
      </Text>
      <ConfirmDialog isOpen={confirmLogout} title="Abmelden?" message="Du kannst dich jederzeit wieder anmelden." confirmLabel="Abmelden" onConfirm={() => void logout()} onClose={() => setConfirmLogout(false)} />
    </Screen>
  );
}

/** Eigenen Kreis wählen oder wechseln; jede neue Wahl muss eine Lehrkraft bestätigen. */
function CirclePanel() {
  const user = useUser();
  const { api, setUser } = useSession();
  const circles = useCircles();
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  const choose = async (circleId: string) => {
    setBusy(true);
    try {
      setUser(await api.chooseCircle(circleId || null));
      notify('success', circleId ? 'Kreis gewählt' : 'Kreis entfernt', circleId ? 'Eine Lehrkraft bestätigt deine Wahl.' : undefined);
    } catch (e) {
      notify('error', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <SectionHeader title="Mein Kreis" />
      <Panel className="p-5 gap-3">
        <HStack className="items-center gap-2">
          <Icon as={UsersRound} size="md" className="text-secondary-900" />
          <Text bold className="flex-1 text-typography-900">Kreis</Text>
          <Text size="sm" className={user.circleStatus === 'Confirmed' ? 'text-success-700' : 'text-typography-500'}>{circleStatusLabel[user.circleStatus]}</Text>
        </HStack>
        {circles.isError ? (
          <Banner tone="danger">{errorMessage(circles.error)}</Banner>
        ) : (
          <SelectField
            label="Mein Kreis"
            value={user.circleId ?? ''}
            onChange={(v) => void (busy || choose(v))}
            options={[
              { value: '', label: 'Kein Kreis', description: 'Du siehst Kurse für alle und Kurse mit Schlüssel.' },
              ...(circles.data ?? []).map((c) => ({ value: c.id, label: c.name, description: c.description || undefined })),
            ]}
          />
        )}
        <Text size="sm" className="text-typography-500">
          Nach einem Wechsel siehst du die Kurse des neuen Kreises erst, wenn eine Lehrkraft dich bestätigt hat.
        </Text>
      </Panel>
    </>
  );
}
