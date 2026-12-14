import React, { useState } from 'react';
import { Banner, Panel } from './Layout';
import { TextField } from './fields';
import { ActionButton } from './buttons';
import { HStack } from './ui/hstack';
import { courseTitleError, limits } from '../domain/validation';
import { errorMessage } from '../data/api';
import type { CourseInput } from '../data/types';
import { AudienceFields, audienceError, type AudienceValue } from './AudienceFields';

/** Formular für Kurs anlegen und bearbeiten (gleiche Felder, gleiche Prüfung). */
export function CourseForm({ initial, submitLabel, onSubmit, onCancel }: { initial?: CourseInput; submitLabel: string; onSubmit: (input: CourseInput) => Promise<unknown>; onCancel: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [audience, setAudience] = useState<AudienceValue>({ audience: initial?.audience ?? 'Enrolled', circleIds: initial?.circleIds ?? [] });
  const [audienceProblem, setAudienceProblem] = useState<string>();
  const [titleError, setTitleError] = useState<string>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const error = courseTitleError(title);
    const aError = audienceError(audience);
    setTitleError(error);
    setAudienceProblem(aError);
    if (error || aError) return;
    setBusy(true);
    setServerError(null);
    try {
      await onSubmit({ title: title.trim(), description: description.trim(), audience: audience.audience, circleIds: audience.circleIds });
    } catch (e) {
      setServerError(errorMessage(e));
      setBusy(false);
    }
  };

  return (
    <Panel className="gap-4 p-5">
      <TextField label="Kurstitel" value={title} onChangeText={setTitle} error={titleError} maxLength={limits.courseTitleMax} placeholder="z. B. Tajwid für Anfänger" />
      <TextField
        label="Beschreibung"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={limits.courseDescriptionMax}
        hint="Worum geht es, für wen ist der Kurs, wann findet er statt?"
        placeholder="Kurze Beschreibung für die Teilnehmenden"
      />
      <AudienceFields value={audience} onChange={setAudience} error={audienceProblem} />
      {!!serverError && <Banner tone="danger">{serverError}</Banner>}
      <HStack className="gap-3 justify-end flex-wrap">
        <ActionButton label="Abbrechen" variant="secondary" onPress={onCancel} />
        <ActionButton label={submitLabel} onPress={submit} busy={busy} />
      </HStack>
    </Panel>
  );
}
