import React, { useCallback, useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Image, Modal, Platform, ScrollView, useWindowDimensions, View } from 'react-native';
import { ChevronLeft, ChevronRight, Download, ExternalLink, FileQuestion, RotateCw, X } from 'lucide-react-native';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Pressable } from '../ui/pressable';
import { Spinner } from '../ui/spinner';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { errorMessage } from '../../data/api';
import { openUrl } from '../../data/openUrl';
import { downloadFile, openPdf, pdfPagesSupported, type PdfDocument, type PdfPage } from '../../data/pdf';
import type { Material } from '../../data/types';
import { formatFileSize } from '../../domain/format';
import { brand } from '../../theme';

export type PreviewKind = 'image' | 'pdf' | 'other';
export function previewKind(contentType: string | null, fileName: string | null): PreviewKind {
  const type = contentType ?? '';
  if (type.startsWith('image/')) return 'image';
  if (type === 'application/pdf' || /\.pdf$/i.test(fileName ?? '')) return 'pdf';
  return 'other';
}

type Loaded = { url: string; doc?: PdfDocument };

/**
 * Vorschau einer Datei aus dem Kursmaterial (README, Abschnitt 5 „Material“): Bilder groß, PDFs
 * seitenweise zum Blättern (Pfeile, Tastatur ← →), dazu Herunterladen. Andere Dateien: Download bzw.
 * Öffnen. In der App öffnen PDFs im Systembetrachter.
 */
export function FilePreview({ material, getUrl, onClose }: { material: Material; getUrl: () => Promise<string>; onClose: () => void }) {
  const kind = previewKind(material.contentType, material.fileName);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const { width, height } = useWindowDimensions();
  const pageWidth = Math.min(width - 32, 900);

  const file = useQuery<Loaded>({
    queryKey: ['file-preview', material.id, material.version],
    queryFn: async () => {
      const url = await getUrl();
      if (kind === 'pdf' && pdfPagesSupported) return { url, doc: await openPdf(url) };
      if (kind === 'pdf') {
        // App: der Systembetrachter blättert selbst.
        await openUrl(url);
        onClose();
      }
      return { url };
    },
    gcTime: 0,
    staleTime: Infinity,
    retry: false,
  });
  const doc = file.data?.doc;
  useEffect(() => () => doc?.close(), [doc]);
  const rendered = useQuery<PdfPage>({
    queryKey: ['file-preview', material.id, material.version, 'page', page, Math.round(pageWidth)],
    queryFn: () => doc!.render(page, pageWidth),
    enabled: !!doc,
    gcTime: 60_000,
    staleTime: Infinity,
    retry: false,
    placeholderData: keepPreviousData,
  });
  const pageCount = doc?.pageCount ?? 0;

  const go = useCallback((delta: number) => setPage((p) => Math.min(Math.max(1, p + delta), Math.max(1, pageCount))), [pageCount]);

  // Tastatur im Web: ← → blättern.
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go]);

  const url = file.data?.url ?? null;
  const download = async () => {
    if (!url) return;
    setBusy(true);
    setActionError(null);
    try {
      if (Platform.OS === 'web') await downloadFile(url, material.fileName ?? material.title);
      else await openUrl(url);
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const error = file.error ?? rendered.error;
  const [imageFailed, setImageFailed] = useState(false);

  const meta = [material.fileName, material.size ? formatFileSize(material.size) : null].filter(Boolean).join(' · ');
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <VStack className="flex-1" style={{ backgroundColor: brand.viewer }} accessibilityViewIsModal>
        <HStack className="items-center gap-2 px-3 py-2" style={{ minHeight: 56 }}>
          <VStack className="flex-1 min-w-0 px-1">
            <Text bold numberOfLines={1} style={{ color: brand.onSurface }} accessibilityRole="header">{material.title}</Text>
            {!!meta && <Text size="xs" numberOfLines={1} style={{ color: brand.muted }}>{meta}</Text>}
          </VStack>
          {url && Platform.OS === 'web' && <ViewerButton icon={Download} label="Herunterladen" onPress={download} disabled={busy} showLabel={width >= 600} />}
          <ViewerButton icon={X} label="Vorschau schließen" onPress={onClose} />
        </HStack>

        <View style={{ flex: 1 }}>
          {file.isPending ? (
            <Centered><Spinner color={brand.accent} /><Text size="sm" style={{ color: brand.muted }}>Wird geladen …</Text></Centered>
          ) : error || imageFailed ? (
            <Centered>
              <Icon as={FileQuestion} size="xl" style={{ color: brand.accent }} />
              <Text style={{ color: brand.onSurface }} className="text-center">{imageFailed ? 'Das Bild konnte nicht geladen werden.' : errorMessage(error)}</Text>
              <ViewerButton icon={RotateCw} label="Erneut versuchen" onPress={() => (setImageFailed(false), void file.refetch(), void rendered.refetch())} showLabel />
            </Centered>
          ) : kind === 'image' && url ? (
            <Image source={{ uri: url }} resizeMode="contain" accessibilityLabel={material.title} style={{ flex: 1, margin: 16 }} onError={() => setImageFailed(true)} />
          ) : doc ? (
            <ScrollView contentContainerStyle={{ alignItems: 'center', padding: 16, minHeight: height - 140 }}>
              {rendered.data ? (
                <Image
                  source={{ uri: rendered.data.uri }}
                  accessibilityLabel={`${material.title}, Seite ${page} von ${pageCount}`}
                  style={{ width: rendered.data.width, height: rendered.data.height, opacity: rendered.isPlaceholderData ? 0.5 : 1, backgroundColor: brand.onSurface }}
                />
              ) : (
                <Centered><Spinner color={brand.accent} /></Centered>
              )}
            </ScrollView>
          ) : url ? (
            <Centered>
              <Icon as={FileQuestion} size="xl" style={{ color: brand.accent }} />
              <Text style={{ color: brand.onSurface }} className="text-center">Für diese Datei gibt es keine Vorschau.</Text>
              <HStack className="gap-2">
                {Platform.OS === 'web' && <ViewerButton icon={Download} label="Herunterladen" onPress={download} disabled={busy} showLabel />}
                <ViewerButton icon={ExternalLink} label="Öffnen" onPress={() => void openUrl(url).catch((e) => setActionError(errorMessage(e)))} showLabel />
              </HStack>
            </Centered>
          ) : null}
          {!!actionError && <Text size="sm" className="text-center pb-2" style={{ color: brand.accent }}>{actionError}</Text>}
        </View>

        {doc && (
          <HStack className="items-center justify-center gap-3 py-2" style={{ minHeight: 64 }}>
            <ViewerButton icon={ChevronLeft} label="Vorherige Seite" onPress={() => go(-1)} disabled={page <= 1} />
            <Text style={{ color: brand.onSurface, minWidth: 110, textAlign: 'center' }} accessibilityLiveRegion="polite">
              Seite {page} von {pageCount}
            </Text>
            <ViewerButton icon={ChevronRight} label="Nächste Seite" onPress={() => go(1)} disabled={page >= pageCount} />
          </HStack>
        )}
      </VStack>
    </Modal>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <VStack className="flex-1 items-center justify-center gap-3 p-6">{children}</VStack>;
}

function ViewerButton({ icon, label, onPress, disabled, showLabel }: { icon: typeof X; label: string; onPress: () => void; disabled?: boolean; showLabel?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      className={`min-h-12 min-w-12 px-3 flex-row items-center justify-center gap-2 rounded-lg data-[hover=true]:bg-primary-400 data-[focus-visible=true]:border-2 data-[focus-visible=true]:border-tertiary-200 ${disabled ? 'opacity-40' : ''}`}
    >
      <Icon as={icon} size="md" style={{ color: brand.onSurface }} />
      {showLabel && <Text size="sm" bold style={{ color: brand.onSurface }}>{label}</Text>}
    </Pressable>
  );
}
