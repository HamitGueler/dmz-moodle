import React, { useState } from 'react';
import * as DocumentPicker from 'expo-document-picker';
import { ArrowDown, ArrowUp, ExternalLink, FileAudio, FileImage, FileText, FileVideo, Link2, NotebookPen, Paperclip, Pencil, Trash2, Upload } from 'lucide-react-native';
import type { LucideIcon } from 'lucide-react-native';
import { ActionButton, IconButton } from '../buttons';
import { ConfirmDialog, useNotify } from '../feedback';
import { TextField } from '../fields';
import { Markdown } from '../Markdown';
import { Banner, Panel } from '../Layout';
import { HStack } from '../ui/hstack';
import { Heading } from '../ui/heading';
import { Icon } from '../ui/icon';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { MarkdownEditor } from './MarkdownEditor';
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

/**
 * Material eines Abschnitts (README, Abschnitt 5 „Material“): Markdown-Texte, Links und Dateien.
 * Verwaltende schreiben, laden hoch, sortieren und löschen; alle anderen lesen und öffnen.
 */
export function MaterialList({ courseId, section, editable, actions }: { courseId: string; section: Section; editable: boolean; actions: Actions }) {
  const notify = useNotify();
  const fileLink = useFileLink();
  const [editor, setEditor] = useState<{ kind: 'Text' | 'Link'; material?: Material } | null>(null);
  const [toDelete, setToDelete] = useState<Material | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const items = section.materials;

  const run = async (fn: () => Promise<unknown>, success?: string) => {
    try {
      await fn();
      if (success) notify('success', success);
    } catch (e) {
      notify('error', 'Nicht gespeichert', errorMessage(e));
    }
  };

  const move = (index: number, delta: number) => {
    const ids = items.map((m) => m.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(index + delta, 0, moved!);
    return run(() => actions.reorderMaterials.mutateAsync({ sectionId: section.id, ids }));
  };

  const open = async (m: Material) => {
    try {
      if (m.kind === 'Link' && m.url) return await openUrl(m.url);
      const link = await fileLink.mutateAsync({ courseId, sectionId: section.id, materialId: m.id });
      await openUrl(link.url);
    } catch (e) {
      notify('error', 'Öffnen nicht möglich', errorMessage(e));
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
    <VStack className="gap-2 mt-2">
      {items.length === 0 && !editable && <Text size="sm" className="text-typography-500">Noch kein Material in diesem Abschnitt.</Text>}
      {items.map((m, i) =>
        editor?.material?.id === m.id ? (
          <MaterialEditor
            key={m.id}
            kind={editor.kind}
            initial={m}
            onCancel={() => setEditor(null)}
            onSave={async (input) => {
              await actions.updateMaterial.mutateAsync({ sectionId: section.id, materialId: m.id, input, version: m.version });
              setEditor(null);
              notify('success', 'Material gespeichert');
            }}
          />
        ) : (
          <VStack key={m.id} className="rounded-xl border border-outline-200 bg-background-50 p-3 gap-2">
            <HStack className="items-center gap-3">
              <VStack className="w-10 h-10 rounded-xl bg-secondary-100 items-center justify-center">
                <Icon as={m.kind === 'File' ? fileIcon(m.contentType) : kindIcon[m.kind]} size="md" className="text-secondary-900" />
              </VStack>
              <VStack className="flex-1">
                <Text bold className="text-typography-900">{m.title}</Text>
                {m.kind === 'File' && (
                  <Text size="xs" className="text-typography-500">{`${m.fileName ?? ''}${m.size ? ' · ' + formatFileSize(m.size) : ''}`}</Text>
                )}
                {m.kind === 'Link' && (
                  <Text size="xs" numberOfLines={1} className="text-typography-500">{m.url}</Text>
                )}
              </VStack>
              {m.kind !== 'Text' && (
                <ActionButton label={m.kind === 'File' ? 'Öffnen' : 'Link öffnen'} icon={ExternalLink} size="md" variant="secondary" onPress={() => void open(m)} busy={fileLink.isPending && fileLink.variables?.materialId === m.id} />
              )}
            </HStack>
            {m.kind === 'Text' && m.body && <Markdown source={m.body} />}
            {editable && (
              <HStack className="justify-end gap-1 flex-wrap">
                <IconButton icon={ArrowUp} label={`${m.title} nach oben`} disabled={i === 0 || actions.reorderMaterials.isPending} onPress={() => move(i, -1)} />
                <IconButton icon={ArrowDown} label={`${m.title} nach unten`} disabled={i === items.length - 1 || actions.reorderMaterials.isPending} onPress={() => move(i, 1)} />
                {m.kind !== 'File' && <IconButton icon={Pencil} label={`${m.title} bearbeiten`} onPress={() => setEditor({ kind: m.kind as 'Text' | 'Link', material: m })} />}
                <IconButton icon={Trash2} tone="danger" label={`${m.title} löschen`} onPress={() => setToDelete(m)} />
              </HStack>
            )}
          </VStack>
        ),
      )}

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
        <HStack className="gap-2 flex-wrap">
          <ActionButton label="Text" icon={NotebookPen} size="md" variant="secondary" onPress={() => setEditor({ kind: 'Text' })} />
          <ActionButton label="Link" icon={Link2} size="md" variant="secondary" onPress={() => setEditor({ kind: 'Link' })} />
          <ActionButton label="Datei hochladen" icon={Upload} size="md" variant="secondary" onPress={() => void pickAndUpload()} busy={actions.upload.isPending} />
        </HStack>
      )}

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
