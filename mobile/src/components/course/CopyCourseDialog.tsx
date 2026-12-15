import React, { useState } from 'react';
import { AlertDialog, AlertDialogBackdrop, AlertDialogBody, AlertDialogContent, AlertDialogFooter, AlertDialogHeader } from '../ui/alert-dialog';
import { ActionButton } from '../buttons';
import { AudienceFields, audienceError, type AudienceValue } from '../AudienceFields';
import { TextField } from '../fields';
import { Banner } from '../Layout';
import { Heading } from '../ui/heading';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { errorMessage } from '../../data/api';
import type { CopyCourseInput, CourseDetail } from '../../data/types';
import { courseTitleError, limits } from '../../domain/validation';

/**
 * Kurs kopieren, z. B. „Usul al-Fiqh“ vom Brüderkreis für den Schwesternkreis: Abschnitte und
 * Material werden übernommen, Teilnehmende und Schlüssel nicht. Die Kopie startet als Entwurf.
 */
export function CopyCourseDialog({ course, isOpen, onClose, onCopy }: { course: CourseDetail; isOpen: boolean; onClose: () => void; onCopy: (input: CopyCourseInput) => Promise<unknown> }) {
  // Wird beim Öffnen neu eingehängt (siehe Kursseite), daher reicht der Startwert.
  const [title, setTitle] = useState(`${course.title} (Kopie)`.slice(0, limits.courseTitleMax));
  const [audience, setAudience] = useState<AudienceValue>({ audience: course.audience, circleIds: course.circles.map((c) => c.id) });
  const [errors, setErrors] = useState<{ title?: string; audience?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const next = { title: courseTitleError(title), audience: audienceError(audience) };
    setErrors(next);
    if (next.title || next.audience) return;
    setBusy(true);
    setServerError(null);
    try {
      await onCopy({ title: title.trim(), audience: audience.audience, circleIds: audience.circleIds });
      onClose();
    } catch (e) {
      setServerError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog isOpen={isOpen} onClose={onClose} size="lg">
      <AlertDialogBackdrop />
      <AlertDialogContent className="rounded-2xl bg-background-0 p-6 gap-4">
        <AlertDialogHeader>
          <Heading size="md" className="text-typography-900">Kurs kopieren</Heading>
        </AlertDialogHeader>
        <AlertDialogBody>
          <VStack className="gap-4">
            <Text className="text-typography-600">Abschnitte und Material werden übernommen. Die Kopie startet als Entwurf ohne Teilnehmende.</Text>
            <TextField label="Titel der Kopie" value={title} onChangeText={setTitle} error={errors.title} maxLength={limits.courseTitleMax} />
            <AudienceFields value={audience} onChange={setAudience} error={errors.audience} />
            {!!serverError && <Banner tone="danger">{serverError}</Banner>}
          </VStack>
        </AlertDialogBody>
        <AlertDialogFooter className="gap-3">
          <ActionButton label="Abbrechen" variant="secondary" onPress={onClose} className="flex-1" />
          <ActionButton label="Kopie anlegen" onPress={submit} busy={busy} className="flex-1" />
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
