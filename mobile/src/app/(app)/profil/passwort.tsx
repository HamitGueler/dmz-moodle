import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { ActionButton } from '../../../components/buttons';
import { useNotify } from '../../../components/feedback';
import { PasswordField } from '../../../components/fields';
import { Banner, Panel, Screen } from '../../../components/Layout';
import { useApi, useSession, useUser } from '../../../auth/session';
import { errorMessage } from '../../../data/api';
import { passwordError } from '../../../domain/validation';

/** Passwort ändern; beim ersten Anmelden mit Startpasswort Pflicht (kein Zurück). */
export default function ChangePasswordScreen() {
  const user = useUser();
  const api = useApi();
  const { applyToken } = useSession();
  const router = useRouter();
  const notify = useNotify();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState<{ next?: string; repeat?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const forced = user.mustChangePassword;

  const submit = async () => {
    const e = { next: passwordError(next), repeat: next !== repeat ? 'Die Passwörter stimmen nicht überein.' : undefined };
    setErrors(e);
    if (e.next || e.repeat) return;
    setBusy(true);
    setServerError(null);
    try {
      await applyToken(await api.changePassword(current, next));
      notify('success', 'Passwort geändert');
      if (router.canGoBack()) router.back();
      else router.replace('/');
    } catch (err) {
      setServerError(errorMessage(err));
      setBusy(false);
    }
  };

  return (
    <Screen title="Passwort ändern" onBack={forced ? undefined : () => router.back()}>
      {forced && <Banner tone="warning" title="Neues Passwort festlegen">Du hast ein Startpasswort erhalten. Bitte lege jetzt dein eigenes Passwort fest.</Banner>}
      <Panel className="p-5 gap-4">
        <PasswordField label={forced ? 'Startpasswort' : 'Aktuelles Passwort'} value={current} onChangeText={setCurrent} />
        <PasswordField label="Neues Passwort" value={next} onChangeText={setNext} autoComplete="password-new" error={errors.next} hint="Mindestens 10 Zeichen." />
        <PasswordField label="Neues Passwort wiederholen" value={repeat} onChangeText={setRepeat} autoComplete="password-new" error={errors.repeat} onSubmitEditing={submit} />
        {!!serverError && <Banner tone="danger">{serverError}</Banner>}
        <ActionButton label="Passwort speichern" onPress={submit} busy={busy} className="self-start" />
      </Panel>
    </Screen>
  );
}
