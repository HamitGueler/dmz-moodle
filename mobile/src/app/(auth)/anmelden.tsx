import React, { useState } from 'react';
import { Link } from 'expo-router';
import { AuthShell } from '../../components/AuthShell';
import { Banner } from '../../components/Layout';
import { PasswordField, TextField } from '../../components/fields';
import { Button, ButtonSpinner, ButtonText } from '../../components/ui/button';
import { HStack } from '../../components/ui/hstack';
import { Text } from '../../components/ui/text';
import { useSession } from '../../auth/session';
import { errorMessage } from '../../data/api';
import { isPreview } from '../../data/config';
import { PREVIEW_PASSWORD } from '../../data/preview/server';

export default function LoginScreen() {
  const { login, state } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const reason = state.status === 'signedOut' ? state.reason : undefined;

  const submit = async () => {
    if (!username.trim() || !password) {
      setError('Bitte Benutzername und Passwort eingeben.');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login(username, password);
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Willkommen zurück" subtitle="Melde dich an, um zu deinen Kursen zu gelangen.">
      {!!reason && !error && <Banner tone="warning">{reason}</Banner>}
      {isPreview && (
        <Banner tone="neutral" title="Vorschau ohne Server">
          {`Testkonten: admin, lehrer, schueler · Passwort: ${PREVIEW_PASSWORD}. Daten bleiben nur in diesem Gerät.`}
        </Banner>
      )}
      <TextField label="Benutzername" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username" textContentType="username" returnKeyType="next" />
      <PasswordField label="Passwort" value={password} onChangeText={setPassword} onSubmitEditing={submit} returnKeyType="go" />
      {!!error && <Banner tone="danger">{error}</Banner>}
      <Button size="xl" className="rounded-xl h-[52px]" onPress={submit} isDisabled={busy} accessibilityLabel="Anmelden">
        {busy && <ButtonSpinner className="mr-2" />}
        <ButtonText>Anmelden</ButtonText>
      </Button>
      <HStack className="justify-center items-center gap-1 flex-wrap">
        <Text className="text-typography-500">Neu hier?</Text>
        <Link href="/registrieren" accessibilityRole="link">
          <Text bold className="text-primary-500 underline">Konto mit Gemeinschaftscode erstellen</Text>
        </Link>
      </HStack>
      <Text size="xs" className="text-center text-typography-400">Passwort vergessen? Wende dich an deine Lehrkraft oder die Verwaltung.</Text>
    </AuthShell>
  );
}
