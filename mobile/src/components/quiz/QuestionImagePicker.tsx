import React, { useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { ImagePlus, Trash2 } from 'lucide-react-native';
import { ActionButton } from '../buttons';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { HStack } from '../ui/hstack';
import { errorMessage } from '../../data/api';
import { useQuizActions } from '../../data/queries';
import type { QuizImage } from '../../data/types';
import { bannerImageError } from '../../domain/validation';
import { useCourseRoute } from '../../navigation/courseRoute';
import { QuestionImage } from './media';

const imageTypes = ['image/png', 'image/jpeg', 'image/webp'];

/** Bild zu einer Frage anhängen oder entfernen (Bild-Frage). Das Bild gehört erst nach dem Speichern des Quiz zur Frage. */
export function QuestionImagePicker({ n, imageUrl, onChange }: { n: number; imageUrl: string | null; onChange: (image: QuizImage | null) => void }) {
  const { courseId } = useCourseRoute();
  const actions = useQuizActions(courseId);
  const [error, setError] = useState<string>();

  const pick = async () => {
    setError(undefined);
    const result = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true, type: imageTypes });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    const size = asset.size ?? asset.file?.size ?? 0;
    const problem = bannerImageError(asset.name, size);
    if (problem) return setError(problem);
    try {
      onChange(await actions.uploadImage.mutateAsync({ name: asset.name, size, mimeType: asset.mimeType, uri: asset.uri, file: asset.file }));
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  return (
    <VStack className="gap-2">
      {!!imageUrl && <QuestionImage url={imageUrl} label={`Bild zu Frage ${n}`} />}
      <HStack className="gap-2 flex-wrap">
        <ActionButton label={imageUrl ? `Bild zu Frage ${n} ersetzen` : `Bild zu Frage ${n} hinzufügen`} icon={ImagePlus} variant="secondary" size="md" onPress={() => void pick()} busy={actions.uploadImage.isPending} />
        {!!imageUrl && <ActionButton label={`Bild zu Frage ${n} entfernen`} icon={Trash2} variant="ghost" size="md" onPress={() => onChange(null)} />}
      </HStack>
      {!!error && <Text size="sm" className="text-error-600" accessibilityRole="alert">{error}</Text>}
    </VStack>
  );
}
