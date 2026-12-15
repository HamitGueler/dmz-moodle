import React, { useState } from 'react';
import { ActionButton } from '../buttons';
import { SelectField, TextField } from '../fields';
import { Banner, Panel } from '../Layout';
import { Heading } from '../ui/heading';
import { HStack } from '../ui/hstack';
import { Switch } from '../ui/switch';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { errorMessage } from '../../data/api';
import type { Notice, NoticeInput } from '../../data/types';
import { splitDateTime } from '../../domain/format';
import { type ExpiryChoice, expiryOptions, noticeLimits, noticeTitleError, resolveExpiry } from '../../domain/notices';
import { parseDue } from '../../domain/validation';

/**
 * Hinweis anlegen oder ändern (README, Abschnitt 5 „Hinweise und Fristen“): Titel, Text, optional ein
 * Termin, und wann der Hinweis von selbst verschwindet.
 */
export function NoticeEditor({ initial, placeholder, onSave, onCancel }: { initial?: Notice; placeholder: string; onSave: (input: NoticeInput) => Promise<unknown>; onCancel: () => void }) {
  const due = initial?.dueAt ? splitDateTime(initial.dueAt) : null;
  const expires = initial?.expiresAt ? splitDateTime(initial.expiresAt) : null;
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [hasDue, setHasDue] = useState(!!due);
  const [dueDate, setDueDate] = useState(due?.date ?? '');
  const [dueTime, setDueTime] = useState(due?.time ?? '10:00');
  const [expiry, setExpiry] = useState<ExpiryChoice>(initial ? (initial.expiresAt ? 'datum' : 'nie') : '1w');
  const [expiryDate, setExpiryDate] = useState(expires?.date ?? '');
  const [errors, setErrors] = useState<{ title?: string; due?: string; expiry?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const next: typeof errors = { title: noticeTitleError(title) };
    let dueAt: string | null = null;
    if (hasDue) {
      const parsed = parseDue(dueDate, dueTime);
      if ('error' in parsed) next.due = parsed.error;
      else dueAt = parsed.iso;
    }
    const resolved = resolveExpiry(expiry, dueAt, expiryDate);
    if ('error' in resolved) next.expiry = resolved.error;
    setErrors(next);
    if (next.title || next.due || next.expiry || 'error' in resolved) return;
    setBusy(true);
    try {
      await onSave({ title: title.trim(), body: body.trim(), dueAt, expiresAt: resolved.expiresAt });
    } catch (e) {
      setErrors({ form: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel className="gap-3 border-primary-200">
      <Heading size="sm">{initial ? 'Hinweis bearbeiten' : 'Neuer Hinweis'}</Heading>
      <TextField label="Titel" value={title} onChangeText={setTitle} maxLength={noticeLimits.titleMax} placeholder={placeholder} error={errors.title} autoFocus />
      <TextField label="Text (optional)" value={body} onChangeText={setBody} maxLength={noticeLimits.bodyMax} multiline />
      <HStack className="items-center gap-3 min-h-12">
        <VStack className="flex-1">
          <Text bold size="sm" className="text-typography-900">Mit Termin oder Frist</Text>
          <Text size="sm" className="text-typography-500">Erscheint dann sortiert nach Datum in der Übersicht.</Text>
        </VStack>
        <Switch value={hasDue} onValueChange={setHasDue} accessibilityLabel="Mit Termin oder Frist" />
      </HStack>
      {hasDue && (
        <HStack className="gap-3">
          <VStack className="flex-1">
            <TextField label="Datum" value={dueDate} onChangeText={setDueDate} placeholder="TT.MM.JJJJ" keyboardType="numbers-and-punctuation" maxLength={10} />
          </VStack>
          <VStack className="w-28">
            <TextField label="Uhrzeit" value={dueTime} onChangeText={setDueTime} placeholder="HH:MM" keyboardType="numbers-and-punctuation" maxLength={5} />
          </VStack>
        </HStack>
      )}
      {!!errors.due && <Text size="sm" className="text-error-600">{errors.due}</Text>}
      <SelectField label="Verschwindet von selbst" value={expiry} options={expiryOptions} onChange={setExpiry} />
      {expiry === 'datum' && <TextField label="Verschwindet nach dem" value={expiryDate} onChangeText={setExpiryDate} placeholder="TT.MM.JJJJ" keyboardType="numbers-and-punctuation" maxLength={10} />}
      {!!errors.expiry && <Text size="sm" className="text-error-600">{errors.expiry}</Text>}
      {!!errors.form && <Banner tone="danger">{errors.form}</Banner>}
      <HStack className="gap-2 justify-end flex-wrap">
        <ActionButton label="Abbrechen" variant="secondary" size="md" onPress={onCancel} />
        <ActionButton label={initial ? 'Speichern' : 'Hinweis veröffentlichen'} size="md" onPress={save} busy={busy} />
      </HStack>
    </Panel>
  );
}
