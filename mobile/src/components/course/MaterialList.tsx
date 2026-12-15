import React, { useCallback, useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { ChevronDown, ChevronUp, Download, Eye, ExternalLink, FileAudio, FileImage, FileText, FileVideo, Link2, NotebookPen, Paperclip, Pencil, Trash2, Upload } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ActionButton, IconButton } from '../buttons';
import { RowActions } from '../ActionMenu';
import { ConfirmDialog, useNotify } from '../feedback';
import { TextField } from '../fields';
import { Markdown } from '../Markdown';
import { Banner, Panel } from '../Layout';
import { HStack } from '../ui/hstack';
import { Heading } from '../ui/heading';
import { Pressable } from '../ui/pressable';
import { SortableList } from '../Sortable';
import { Icon } from '../ui/icon';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { MarkdownEditor } from './MarkdownEditor';
import { FilePreview, previewKind } from './FilePreview';
import { Platform } from 'react-native';
import { downloadFile } from '../../data/pdf';
import { errorMessage } from '../../data/api';
import { openUrl } from '../../data/openUrl';
import { useFileLink, type useCourseActions } from '../../data/queries';
import type { Material, MaterialKind, Section } from '../../data/types';
import { formatFileSize } from '../../domain/format';
import { fileError, limits, materialBodyError, materialTitleError, urlError } from '../../domain/validation';

type Actions = ReturnType<typeof useCourseActions>;

function fileIcon(contentType: string | null): LucideIcon {
  if (contentType?.startsWith('image/')) return FileImage;
  if (contentType?.startsWith('audio/')) return FileAudio;
  if (contentType?.startsWith('video/')) return FileVideo;
  return FileText;
}

const kindIcon: Record<MaterialKind, LucideIcon> = { Text: NotebookPen, Link: Link2, File: Paperclip };

/** Dateiendung als kurzes Etikett (z. B. „PDF“) für die Vorschauzeile. */
const extensionOf = (name: string | null) => {
  const ext = name?.split('.').pop();
  return ext && ext !== name ? ext.slice(0, 4).toUpperCase() : null;
};

/** Lange Texte zeigen zuerst nur den Anfang, damit ein Abschnitt nicht den halben Bildschirm füllt. */
const LONG_TEXT = 160;

/**
 * Material eines Abschnitts (README, Abschnitt 5 „Material“): Markdown-Texte, Links und Dateien als
 * kompakte Zeilen (Dateien mit Typ und Größe, lange Texte zunächst gekürzt). Verwaltende schreiben,
 * laden hoch, sortieren per Griff und löschen; alle anderen lesen und öffnen.
 */
export function MaterialList({ courseId, section, editable, actions }: { courseId: string; section: Section; editable: boolean; actions: Actions }) {
  const notify = useNotify();
  const fileLink = useFileLink();
  const [editor, setEditor] = useState<{ kind: 'Text' | 'Link'; material?: Material } | null>(null);
  const [toDelete, setToDelete] = useState<Material | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [preview, setPreview] = useState<Material | null>(null);
  const previewId = preview?.id;
  const getPreviewUrl = useCallback(
    () => fileLink.mutateAsync({ courseId, sectionId: section.id, materialId: previewId ?? '' }).then((l) => l.url),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [courseId, section.id, previewId],
  );
  const items = section.materials;

  const run = async (fn: () => Promise<unknown>, success?: string) => {
    try {
      await fn();
      if (success) notify('success', success);
    } catch (e) {
      notify('error', 'Nicht gespeichert', errorMessage(e));
    }
  };


  const open = async (m: Material) => {
    try {
      if (m.kind === 'Link' && m.url) return await openUrl(m.url);
      // Bilder und PDFs in der Vorschau (PDF zum Blättern); andere Dateien öffnen bzw. herunterladen.
      if (m.kind === 'File' && previewKind(m.contentType, m.fileName) !== 'other') return setPreview(m);
      const link = await fileLink.mutateAsync({ courseId, sectionId: section.id, materialId: m.id });
      await openUrl(link.url);
    } catch (e) {
      notify('error', 'Öffnen nicht möglich', errorMessage(e));
    }
  };

  const download = async (m: Material) => {
    try {
      const link = await fileLink.mutateAsync({ courseId, sectionId: section.id, materialId: m.id });
      await downloadFile(link.url, m.fileName ?? m.title);
    } catch (e) {
      notify('error', 'Herunterladen nicht möglich', errorMessage(e));
    }
  };

  const pickAndUpload = async () => {
    setUploadError(null);
    const result = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    const size = asset.size ?? asset.file?.size ?? 0;
    const problem = fileError(asset.name, size);
    if (problem) {
      setUploadError(problem);
      return;
    }
    try {
      await actions.upload.mutateAsync({ sectionId: section.id, file: { name: asset.name, size, mimeType: asset.mimeType, uri: asset.uri, file: asset.file } });
      notify('success', 'Datei hochgeladen', asset.name);
    } catch (e) {
      setUploadError(errorMessage(e));
    }
  };

  return (
    <VStack className="gap-1 mt-1">
      {items.length === 0 && !editable && <Text size="sm" className="text-typography-500">Noch kein Material in diesem Abschnitt.</Text>}
      <SortableList
        items={items}
        gap={4}
        label={(m) => m.title}
        disabled={!editable || actions.reorderMaterials.isPending}
        onMove={(ids) => void run(() => actions.reorderMaterials.mutateAsync({ sectionId: section.id, ids }))}
        renderItem={(m, _i, handle) => {
          if (editor?.material?.id === m.id)
            return (
              <MaterialEditor
                kind={editor.kind}
                initial={m}
                onCancel={() => setEditor(null)}
                onSave={async (input) => {
                  await actions.updateMaterial.mutateAsync({ sectionId: section.id, materialId: m.id, input, version: m.version });
                  setEditor(null);
                  notify('success', 'Material gespeichert');
                }}
              />
            );
          const ext = m.kind === 'File' ? extensionOf(m.fileName) : null;
          const long = m.kind === 'Text' && (m.body?.length ?? 0) > LONG_TEXT;
          const open_ = !!expanded[m.id];
          return (
            <VStack className="rounded-lg border border-outline-100 bg-background-50 px-2 py-1.5 gap-1">
              <HStack className="items-center gap-2">
                {editable && handle}
                {ext ? (
                  <VStack className="min-w-9 h-7 px-1 rounded-md bg-secondary-200 items-center justify-center" accessibilityLabel={`${ext}-Datei`}>
                    <Text size="2xs" bold className="text-secondary-900">{ext}</Text>
                  </VStack>
                ) : (
                  <VStack className="w-7 h-7 rounded-md bg-secondary-100 items-center justify-center">
                    <Icon as={m.kind === 'File' ? fileIcon(m.contentType) : kindIcon[m.kind]} size="sm" className="text-secondary-900" />
                  </VStack>
                )}
                <Pressable
                  className="flex-1 min-w-0"
                  disabled={m.kind === 'Text'}
                  onPress={() => void open(m)}
                  accessibilityRole={m.kind === 'Text' ? undefined : 'button'}
                  accessibilityLabel={m.kind === 'Text' ? undefined : `${m.title} ${m.kind === 'Link' ? 'öffnen' : 'ansehen'}`}
                >
                  <Text size="sm" bold className={`text-typography-900 ${m.kind !== 'Text' ? 'hover:underline' : ''}`} numberOfLines={1}>{m.title}</Text>
                  {m.kind === 'File' && (
                    <Text size="xs" numberOfLines={1} className="text-typography-500">{`${m.fileName ?? ''}${m.size ? ' · ' + formatFileSize(m.size) : ''}`}</Text>
                  )}
                  {m.kind === 'Link' && <Text size="xs" numberOfLines={1} className="text-typography-500">{m.url}</Text>}
                </Pressable>
                {m.kind === 'Link' && <IconButton icon={ExternalLink} label={`${m.title} öffnen`} onPress={() => void open(m)} />}
                {m.kind === 'File' && previewKind(m.contentType, m.fileName) !== 'other' && (
                  <IconButton icon={Eye} label={`${m.title} ansehen`} onPress={() => void open(m)} />
                )}
                {m.kind === 'File' && (Platform.OS === 'web' ? (
                  <IconButton icon={Download} label={`${m.title} herunterladen`} onPress={() => void download(m)} disabled={fileLink.isPending && fileLink.variables?.materialId === m.id} />
                ) : previewKind(m.contentType, m.fileName) === 'other' ? (
                  <IconButton icon={ExternalLink} label={`${m.title} öffnen`} onPress={() => void open(m)} disabled={fileLink.isPending && fileLink.variables?.materialId === m.id} />
                ) : null)}
                {editable && (
                  <RowActions
                    title={`Material „${m.title}“`}
                    actions={[
                      ...(m.kind !== 'File' ? [{ icon: Pencil, label: `${m.title} bearbeiten`, onPress: () => setEditor({ kind: m.kind as 'Text' | 'Link', material: m }) }] : []),
                      { icon: Trash2, tone: 'danger' as const, label: `${m.title} löschen`, onPress: () => setToDelete(m) },
                    ]}
                  />
                )}
              </HStack>
              {m.kind === 'Text' && m.body && (
                <VStack className={editable ? 'pl-10' : 'pl-9'}>
                  <VStack style={long && !open_ ? { maxHeight: 96, overflow: 'hidden' } : undefined}>
                    <Markdown source={m.body} />
                  </VStack>
                  {long && (
                    <Pressable onPress={() => setExpanded((x) => ({ ...x, [m.id]: !open_ }))} accessibilityRole="button" accessibilityState={{ expanded: open_ }} className="min-h-10 flex-row items-center gap-1 self-start">
                      <Icon as={open_ ? ChevronUp : ChevronDown} size="xs" className="text-primary-500" />
                      <Text size="xs" bold className="text-primary-500">{open_ ? 'Weniger anzeigen' : 'Weiterlesen'}</Text>
                    </Pressable>
                  )}
                </VStack>
              )}
            </VStack>
          );
        }}
      />

      {editable && editor && !editor.material && (
        <MaterialEditor
          kind={editor.kind}
          onCancel={() => setEditor(null)}
          onSave={async (input) => {
            await actions.addMaterial.mutateAsync({ sectionId: section.id, input: { kind: editor.kind, ...input } });
            setEditor(null);
            notify('success', editor.kind === 'Text' ? 'Text hinzugefügt' : 'Link hinzugefügt');
          }}
        />
      )}
      {!!uploadError && <Banner tone="danger" title="Upload fehlgeschlagen">{uploadError}</Banner>}
      {editable && !editor && (
        <HStack className="gap-1 flex-wrap">
          <ActionButton label="Text" icon={NotebookPen} size="sm" variant="ghost" onPress={() => setEditor({ kind: 'Text' })} />
          <ActionButton label="Link" icon={Link2} size="sm" variant="ghost" onPress={() => setEditor({ kind: 'Link' })} />
          <ActionButton label="Datei" icon={Upload} size="sm" variant="ghost" onPress={() => void pickAndUpload()} busy={actions.upload.isPending} />
        </HStack>
      )}

      {preview && <FilePreview material={preview} getUrl={getPreviewUrl} onClose={() => setPreview(null)} />}
      <ConfirmDialog
        isOpen={!!toDelete}
        title="Material löschen?"
        message={`„${toDelete?.title ?? ''}“ wird gelöscht${toDelete?.kind === 'File' ? ', die Datei ebenfalls' : ''}. Das lässt sich nicht rückgängig machen.`}
        confirmLabel="Löschen"
        destructive
        onConfirm={() => toDelete && run(() => actions.deleteMaterial.mutateAsync({ sectionId: section.id, materialId: toDelete.id }), 'Material gelöscht')}
        onClose={() => setToDelete(null)}
      />
    </VStack>
  );
}

function MaterialEditor({ kind, initial, onSave, onCancel }: { kind: 'Text' | 'Link'; initial?: Material; onSave: (input: { title: string; body?: string; url?: string }) => Promise<void>; onCancel: () => void }) {
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [url, setUrl] = useState(initial?.url ?? 'https://');
  const [errors, setErrors] = useState<{ title?: string; content?: string }>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    const next = { title: materialTitleError(title), content: kind === 'Text' ? materialBodyError(body) : urlError(url) };
    setErrors(next);
    if (next.title || next.content) return;
    setBusy(true);
    setServerError(null);
    try {
      await onSave(kind === 'Text' ? { title: title.trim(), body } : { title: title.trim(), url: url.trim() });
    } catch (e) {
      setServerError(errorMessage(e));
      setBusy(false);
    }
  };
  return (
    <Panel className="p-4 gap-3 border-primary-300">
      <Heading size="sm">{initial ? 'Material bearbeiten' : kind === 'Text' ? 'Neuer Text' : 'Neuer Link'}</Heading>
      <TextField label="Titel" value={title} onChangeText={setTitle} maxLength={limits.materialTitleMax} error={errors.title} placeholder={kind === 'Text' ? 'z. B. Zusammenfassung Woche 1' : 'z. B. Vortrag auf YouTube'} autoFocus />
      {kind === 'Text' ? (
        <MarkdownEditor value={body} onChange={setBody} error={errors.content} />
      ) : (
        <TextField label="Adresse" value={url} onChangeText={setUrl} autoCapitalize="none" autoCorrect={false} keyboardType="url" error={errors.content} />
      )}
      {!!serverError && <Banner tone="danger">{serverError}</Banner>}
      <HStack className="gap-3 justify-end">
        <ActionButton label="Abbrechen" variant="secondary" size="md" onPress={onCancel} />
        <ActionButton label="Speichern" size="md" onPress={save} busy={busy} />
      </HStack>
    </Panel>
  );
}
