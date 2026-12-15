import React, { useEffect, useRef, useState } from 'react';
import { Image, Platform } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { Circle, FileUp, Mic, Paperclip, Square, Trash2 } from 'lucide-react-native';
import { ActionButton, IconButton } from '../buttons';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import type { UploadFile } from '../../data/types';
import { openUrl } from '../../data/openUrl';
import { formatFileSize } from '../../domain/format';
import { audioAnswerError, fileError } from '../../domain/validation';

/** Bild zur Frage (Bild-Frage); passt sich ein, ohne zu verzerren oder hochzuskalieren. */
export function QuestionImage({ url, label }: { url: string; label: string }) {
  return (
    <VStack className="rounded-xl overflow-hidden bg-background-50 border border-outline-100 items-center">
      <Image source={{ uri: url }} resizeMode="contain" accessibilityLabel={label} style={{ width: '100%', height: 220 }} />
    </VStack>
  );
}

/** Audio abspielen: im Browser mit dem eingebauten Player, in der App im System-Fenster. */
export function AudioPlayer({ url, label }: { url: string; label: string }) {
  if (Platform.OS === 'web') return React.createElement('audio', { controls: true, src: url, 'aria-label': label, style: { width: '100%', height: 44 } });
  return <ActionButton label={`${label} anhören`} icon={Mic} variant="secondary" size="md" className="self-start" onPress={() => void openUrl(url)} />;
}

/** Abgegebene Datei: Name, Größe und Öffnen. */
export function FileAnswer({ name, size, url, audio }: { name: string; size: number | null; url: string | null; audio?: boolean }) {
  return (
    <VStack className="gap-2">
      <HStack className="items-center gap-2 rounded-xl border border-outline-200 bg-background-0 px-3 min-h-12 py-2">
        <Icon as={Paperclip} size="sm" className="text-typography-500" />
        <Text className="flex-1 min-w-0 text-typography-900" numberOfLines={1}>{name}</Text>
        {size !== null && <Text size="xs" className="text-typography-500">{formatFileSize(size)}</Text>}
      </HStack>
      {!!url && !audio && <ActionButton label={`${name} öffnen`} variant="secondary" size="md" className="self-start" onPress={() => void openUrl(url)} />}
      {!!url && audio && <AudioPlayer url={url} label={`Audio ${name}`} />}
    </VStack>
  );
}

type RecorderState = 'idle' | 'recording';

/**
 * Datei für eine Antwort wählen (Datei-Abgabe) oder, bei Audio, im Browser direkt aufnehmen. Auf dem Handy
 * gibt es die Aufnahme in der Sprachmemo-App; die Datei wird hier ausgewählt.
 */
export function FileAnswerInput({ audio, file, onChange }: { audio: boolean; file?: UploadFile; onChange: (file: UploadFile | undefined) => void }) {
  const [error, setError] = useState<string>();
  const [state, setState] = useState<RecorderState>('idle');
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  const [preview, setPreview] = useState<string>();
  const canRecord = audio && Platform.OS === 'web' && typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined';

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const pick = async () => {
    setError(undefined);
    const result = await DocumentPicker.getDocumentAsync({ multiple: false, copyToCacheDirectory: true, type: audio ? 'audio/*' : undefined });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset) return;
    const size = asset.size ?? asset.file?.size ?? 0;
    const problem = audio ? audioAnswerError(asset.name, size) : fileError(asset.name, size);
    if (problem) return setError(problem);
    setPreview(asset.uri);
    onChange({ name: asset.name, size, mimeType: asset.mimeType, uri: asset.uri, file: asset.file });
  };

  const start = async () => {
    setError(undefined);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const rec = new MediaRecorder(stream);
      rec.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data);
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
        const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
        const name = `aufnahme.${ext}`;
        const problem = audioAnswerError(name, blob.size);
        if (problem) return setError(problem);
        setPreview(URL.createObjectURL(blob));
        onChange({ name, size: blob.size, mimeType: blob.type, file: blob });
      };
      rec.start();
      recorder.current = rec;
      setSeconds(0);
      setState('recording');
      timer.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      setError('Das Mikrofon ist nicht erlaubt oder nicht verfügbar. Du kannst stattdessen eine Audiodatei auswählen.');
    }
  };

  const stop = () => {
    if (timer.current) clearInterval(timer.current);
    recorder.current?.stop();
    setState('idle');
  };

  const mmss = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  return (
    <VStack className="gap-2">
      {file ? (
        <VStack className="gap-2">
          <FileAnswer name={file.name} size={file.size} url={preview ?? null} audio={audio} />
          <HStack className="gap-2">
            <ActionButton label="Andere Datei wählen" icon={FileUp} variant="secondary" size="md" onPress={() => void pick()} />
            <IconButton icon={Trash2} tone="danger" label="Antwortdatei entfernen" onPress={() => { onChange(undefined); setPreview(undefined); }} />
          </HStack>
        </VStack>
      ) : (
        <HStack className="gap-2 flex-wrap items-center">
          {canRecord && state === 'idle' && <ActionButton label="Aufnahme starten" icon={Mic} size="md" onPress={() => void start()} />}
          {state === 'recording' && (
            <>
              <ActionButton label="Aufnahme beenden" icon={Square} size="md" variant="secondary" onPress={stop} />
              <HStack className="items-center gap-1.5" accessibilityLiveRegion="polite" accessibilityLabel={`Aufnahme läuft, ${mmss}`}>
                <Icon as={Circle} size="sm" className="text-error-600" />
                <Text bold className="text-error-700">{`Aufnahme läuft ${mmss}`}</Text>
              </HStack>
            </>
          )}
          {state === 'idle' && <ActionButton label={audio ? 'Audiodatei wählen' : 'Datei wählen'} icon={FileUp} variant={canRecord ? 'secondary' : 'primary'} size="md" onPress={() => void pick()} />}
        </HStack>
      )}
      {audio && !canRecord && !file && <Text size="xs" className="text-typography-500">Nimm die Antwort mit der Sprachmemo-App auf und wähle die Datei hier aus.</Text>}
      {!!error && <Text size="sm" className="text-error-600" accessibilityRole="alert">{error}</Text>}
    </VStack>
  );
}
