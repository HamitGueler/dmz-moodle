import React, { useState } from 'react';
import { ImageBackground, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Check, ImagePlus, Trash2, Wand2 } from 'lucide-react-native';
import { ActionButton } from '../buttons';
import { useNotify } from '../feedback';
import { Banner, Panel } from '../Layout';
import { Heading } from '../ui/heading';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Pressable } from '../ui/pressable';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { errorMessage } from '../../data/api';
import type { useCourseActions } from '../../data/queries';
import type { CourseDetail } from '../../data/types';
import { bannerColor, courseAccent, courseAccents } from '../../domain/format';
import { bannerImageError, bannerImageTypes } from '../../domain/validation';
import { brand } from '../../theme';

type Actions = ReturnType<typeof useCourseActions>;

const colorNames: Record<string, string> = {
  '#2F404C': 'Marineblau',
  '#3E6B73': 'Petrol',
  '#5B4E7A': 'Violett',
  '#7A5A3A': 'Braun',
  '#2E6B47': 'Grün',
  '#1F5A8A': 'Blau',
  '#8A4B5C': 'Weinrot',
  '#4E5D2E': 'Oliv',
};

/**
 * Kursbanner anpassen (README, Abschnitt 5 „Kursbanner“): Farbe aus der Palette (alle mit weißer
 * Schrift lesbar) oder automatisch; dazu optional ein eigenes Bild (PNG, JPEG, WebP, höchstens 5 MB).
 */
export function BannerPicker({ course, actions }: { course: CourseDetail; actions: Actions }) {
  const notify = useNotify();
  const [error, setError] = useState<string>();
  const current = course.banner?.color ?? null;
  const image = course.banner?.imageUrl ?? null;

  const run = async (fn: () => Promise<unknown>, success: string) => {
    setError(undefined);
    try {
      await fn();
      notify('success', success);
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const pickImage = async () => {
    const result = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true, type: Object.values(bannerImageTypes) });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    const size = asset.size ?? asset.file?.size ?? 0;
    const problem = bannerImageError(asset.name, size);
    if (problem) {
      setError(problem);
      return;
    }
    await run(() => actions.uploadBanner.mutateAsync({ name: asset.name, size, mimeType: asset.mimeType, uri: asset.uri, file: asset.file }), 'Bannerbild gespeichert');
  };

  const busy = actions.setBannerColor.isPending || actions.uploadBanner.isPending || actions.removeBanner.isPending;

  return (
    <Panel className="p-5 gap-4">
      <VStack className="gap-1">
        <Heading size="sm" className="text-typography-900">Kursbanner</Heading>
        <Text size="sm" className="text-typography-600">So erscheint der Kurs in Listen und oben auf der Kursseite.</Text>
      </VStack>

      {/* Vorschau */}
      <View style={{ borderRadius: 16, overflow: 'hidden' }}>
        <ImageBackground source={image ? { uri: image } : undefined} resizeMode="cover" accessibilityIgnoresInvertColors style={{ backgroundColor: bannerColor(course), height: 96 }}>
          <View style={{ flex: 1, padding: 16, justifyContent: 'flex-end', backgroundColor: image ? brand.scrim : 'transparent' }}>
            <Text bold numberOfLines={1} style={{ color: brand.onSurface }} accessibilityLabel={`Vorschau des Banners: ${course.title}`}>
              {course.title}
            </Text>
          </View>
        </ImageBackground>
      </View>

      <VStack className="gap-2">
        <Text bold size="sm" className="text-typography-900">Farbe</Text>
        <HStack className="gap-2 flex-wrap" accessibilityRole="radiogroup" accessibilityLabel="Bannerfarbe">
          <Pressable
            onPress={() => run(() => actions.setBannerColor.mutateAsync(null), 'Automatische Farbe')}
            disabled={busy}
            accessibilityRole="radio"
            accessibilityState={{ checked: current === null }}
            accessibilityLabel="Automatisch"
            className={`h-12 px-3 rounded-xl border-2 flex-row items-center gap-2 ${current === null ? 'border-primary-500' : 'border-outline-200'} data-[focus-visible=true]:border-primary-700`}
          >
            <View style={{ width: 20, height: 20, borderRadius: 6, backgroundColor: courseAccent(course.id) }} />
            <Icon as={Wand2} size="sm" className="text-typography-600" />
            <Text size="sm" className="text-typography-800">Automatisch</Text>
          </Pressable>
          {courseAccents.map((c) => {
            const selected = current === c;
            return (
              <Pressable
                key={c}
                onPress={() => run(() => actions.setBannerColor.mutateAsync(c), `Farbe ${colorNames[c] ?? c} gewählt`)}
                disabled={busy}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                accessibilityLabel={colorNames[c] ?? c}
                className={`w-12 h-12 rounded-xl border-2 items-center justify-center ${selected ? 'border-primary-500' : 'border-transparent'} data-[focus-visible=true]:border-primary-700`}
              >
                <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
                  {selected && <Icon as={Check} size="sm" style={{ color: brand.onSurface }} />}
                </View>
              </Pressable>
            );
          })}
        </HStack>
      </VStack>

      <VStack className="gap-2">
        <Text bold size="sm" className="text-typography-900">Bild (optional)</Text>
        <Text size="sm" className="text-typography-600">PNG, JPEG oder WebP, höchstens 5 MB. Querformat wirkt am besten. Die Farbe bleibt als Hintergrund, solange das Bild lädt.</Text>
        <HStack className="gap-2 flex-wrap">
          <ActionButton label={image ? 'Bild ersetzen' : 'Bild hochladen'} icon={ImagePlus} variant="secondary" size="md" onPress={pickImage} busy={actions.uploadBanner.isPending} disabled={busy} />
          {image && <ActionButton label="Bild entfernen" icon={Trash2} variant="secondary" size="md" onPress={() => run(() => actions.removeBanner.mutateAsync(), 'Bild entfernt')} busy={actions.removeBanner.isPending} disabled={busy} />}
        </HStack>
      </VStack>
      {!!error && <Banner tone="danger" title="Nicht gespeichert">{error}</Banner>}
    </Panel>
  );
}
