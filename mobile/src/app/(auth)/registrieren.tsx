import React, { useState } from 'react';
import { Link } from 'expo-router';
import { AuthShell } from '../../components/AuthShell';
import { Banner } from '../../components/Layout';
import { PasswordField, SelectField, TextField } from '../../components/fields';
import { Button, ButtonSpinner, ButtonText } from '../../components/ui/button';
import { HStack } from '../../components/ui/hstack';
import { Text } from '../../components/ui/text';
import { useSession } from '../../auth/session';
import { errorMessage } from '../../data/api';
import { isPreview } from '../../data/config';
import { PREVIEW_COMMUNITY_CODE } from '../../data/preview/server';
import { useCircles } from '../../data/queries';
import { displayNameError, isCommunityCode, passwordError, usernameError } from '../../domain/validation';

type Errors = Partial<Record<'displayName' | 'username' | 'password' | 'repeat' | 'code', string>>;

export default function RegisterScreen() {
  const { register } = useSession();
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [code, setCode] = useState('');
  // Leere Zeichenkette = „Weiß ich noch nicht“; die Wahl muss eine Lehrkraft bestätigen.
  const [circleId, setCircleId] = useState<string>('');
  const circles = useCircles();
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const validate = (): Errors => ({
    displayName: displayNameError(displayName),
    username: usernameError(username),
    password: passwordError(password),
    repeat: repeat !== password ? 'Die Passwörter stimmen nicht überein.' : undefined,
    code: isCommunityCode(code.trim()) ? undefined : 'Der Gemeinschaftscode hat vier Ziffern.',
  });

  const submit = async () => {
    const next = validate();
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;
    setBusy(true);
    setServerError(null);
    try {
      await register({ username: username.trim().toLowerCase(), displayName: displayName.trim(), password, communityCode: code.trim(), circleId: circleId || null });
    } catch (e) {
      setServerError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <AuthShell title="Konto erstellen" subtitle="Für Schülerinnen und Schüler. Den Gemeinschaftscode bekommst du im Unterricht.">
      {isPreview && <Banner tone="neutral">{`Vorschau: Gemeinschaftscode ${PREVIEW_COMMUNITY_CODE}.`}</Banner>}
      <TextField label="Vor- und Nachname" value={displayName} onChangeText={setDisplayName} autoComplete="name" error={errors.displayName} hint="So sehen dich deine Lehrkräfte." />
      <TextField label="Benutzername" value={username} onChangeText={setUsername} autoCapitalize="none" autoCorrect={false} autoComplete="username-new" error={errors.username} hint="Kleinbuchstaben, Ziffern, Punkt oder Bindestrich, z. B. amina.y" />
      <PasswordField label="Passwort" value={password} onChangeText={setPassword} autoComplete="password-new" error={errors.password} hint="Mindestens 10 Zeichen." />
      <PasswordField label="Passwort wiederholen" value={repeat} onChangeText={setRepeat} autoComplete="password-new" error={errors.repeat} />
      <TextField label="Gemeinschaftscode" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={4} error={errors.code} />
      <SelectField
        label="Mein Kreis"
        value={circleId}
        onChange={setCircleId}
        error={circles.isError ? 'Kreise konnten nicht geladen werden. Du kannst ihn später im Profil wählen.' : undefined}
        options={[
          { value: '', label: 'Weiß ich noch nicht', description: 'Du kannst deinen Kreis später im Profil wählen.' },
          ...(circles.data ?? []).map((c) => ({ value: c.id, label: c.name, description: `${c.description ? c.description + '. ' : ''}Eine Lehrkraft bestätigt deine Wahl.` })),
        ]}
      />
      {!!serverError && <Banner tone="danger">{serverError}</Banner>}
      <Button size="xl" className="rounded-xl h-[52px]" onPress={submit} isDisabled={busy} accessibilityLabel="Konto erstellen">
        {busy && <ButtonSpinner className="mr-2" />}
        <ButtonText>Konto erstellen</ButtonText>
      </Button>
      <HStack className="justify-center items-center gap-1 flex-wrap">
        <Text className="text-typography-500">Schon ein Konto?</Text>
        <Link href="/anmelden" accessibilityRole="link">
          <Text bold className="text-primary-500 underline">Anmelden</Text>
        </Link>
      </HStack>
    </AuthShell>
  );
}
