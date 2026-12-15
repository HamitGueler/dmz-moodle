import React from 'react';
import { Check, X } from 'lucide-react-native';
import { SortableList } from '../Sortable';
import { SelectField, TextField } from '../fields';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import type { Answer, Question, UploadFile } from '../../data/types';
import { FileAnswer, FileAnswerInput } from './media';
import { GAP, normalize, parseGapAnswers, parseMatches, splitPair } from '../../domain/scoring';
import { limits } from '../../domain/validation';

export type Draft = { optionIds: string[]; text: string; file?: UploadFile };

/** Fragetypen mit eigener Eingabe (Lückentext, Zuordnung, Reihenfolge, Kurzantwort); Auswahl und Text bleiben im Quiz-Bildschirm. */
export const hasOwnInput = (q: Question) => q.kind === 'Cloze' || q.kind === 'Matching' || q.kind === 'Ordering' || q.kind === 'ShortAnswer' || q.kind === 'FileUpload' || q.kind === 'Audio';

/** Beantwortet? Die gezeigte Reihenfolge zählt bei „Reihenfolge“ immer als Antwort. */
export function isAnswered(q: Question, d?: Draft): boolean {
  switch (q.kind) {
    case 'Text':
    case 'ShortAnswer':
      return !!d?.text.trim();
    case 'Cloze':
      return parseGapAnswers(d?.text).some((g) => g.trim());
    case 'Matching':
      return Object.values(parseMatches(d?.text)).some(Boolean);
    case 'Ordering':
      return true;
    case 'FileUpload':
    case 'Audio':
      return !!d?.file;
    default:
      return (d?.optionIds.length ?? 0) > 0;
  }
}

/** Dateien der Antworten für das Absenden, je Frage. */
export function toUploads(questions: Question[], drafts: Record<string, Draft>): Record<string, UploadFile> {
  const files: Record<string, UploadFile> = {};
  for (const q of questions) {
    const file = drafts[q.id]?.file;
    if (file && (q.kind === 'FileUpload' || q.kind === 'Audio')) files[q.id] = file;
  }
  return files;
}

/** Antwort für das Absenden: bei „Reihenfolge“ ohne Eingriff die gezeigte Reihenfolge. */
export function toAnswerInput(q: Question, d?: Draft) {
  const optionIds = q.kind === 'Ordering' && !(d?.optionIds.length) ? q.options.map((o) => o.id) : (d?.optionIds ?? []);
  return { questionId: q.id, optionIds, text: d?.text ?? '' };
}

/** Eingabe für die neuen Fragetypen. */
export function AnswerInput({ question: q, index, draft, onChange }: { question: Question; index: number; draft?: Draft; onChange: (d: Draft) => void }) {
  const current: Draft = draft ?? { optionIds: [], text: '' };
  if (q.kind === 'FileUpload' || q.kind === 'Audio')
    return <FileAnswerInput audio={q.kind === 'Audio'} file={current.file} onChange={(file) => onChange({ optionIds: [], text: '', file })} />;
  if (q.kind === 'ShortAnswer')
    return <TextField label="Deine Antwort" value={current.text} maxLength={limits.answerTextMax} onChangeText={(text) => onChange({ optionIds: [], text })} />;

  if (q.kind === 'Cloze') {
    const given = parseGapAnswers(current.text);
    return (
      <VStack className="gap-2">
        <Text size="sm" className="text-typography-500">Fülle die Lücken in der Reihenfolge des Textes.</Text>
        {q.options.map((o, i) => (
          <TextField
            key={o.id}
            label={`Lücke ${i + 1}`}
            value={given[i] ?? ''}
            maxLength={limits.optionTextMax}
            onChangeText={(v) => {
              const next = q.options.map((_, n) => given[n] ?? '');
              next[i] = v;
              onChange({ optionIds: [], text: JSON.stringify(next) });
            }}
          />
        ))}
      </VStack>
    );
  }

  if (q.kind === 'Matching') {
    const matches = parseMatches(current.text);
    return (
      <VStack className="gap-3">
        {q.options.map((o) => (
          <VStack key={o.id} className="gap-1">
            <SelectField<string>
              label={o.text}
              value={matches[o.id] ?? null}
              options={q.choices.map((c) => ({ value: c, label: c }))}
              placeholder="Zuordnen …"
              onChange={(v) => onChange({ optionIds: [], text: JSON.stringify({ ...matches, [o.id]: v }) })}
            />
          </VStack>
        ))}
      </VStack>
    );
  }

  // Reihenfolge: ziehen oder mit den Pfeiltasten am Griff verschieben.
  const order = current.optionIds.length ? current.optionIds.map((id) => q.options.find((o) => o.id === id)!).filter(Boolean) : q.options;
  return (
    <VStack className="gap-2">
      <Text size="sm" className="text-typography-500">Ziehe die Einträge in die richtige Reihenfolge.</Text>
      <SortableList
        items={order}
        label={(o) => o.text}
        onMove={(ids) => onChange({ optionIds: ids, text: '' })}
        renderItem={(o, i, handle) => (
          <HStack className="min-h-12 px-3 py-2 rounded-xl border border-outline-200 bg-background-0 items-center gap-3" accessibilityLabel={`Platz ${i + 1}: ${o.text}`}>
            {handle}
            <Text bold size="sm" className="text-typography-500 w-5">{i + 1}.</Text>
            <Text className="flex-1 text-typography-900">{o.text}</Text>
          </HStack>
        )}
      />
      <Text size="xs" className="text-typography-400">{`Antwortreihenfolge von Frage ${index + 1}`}</Text>
    </VStack>
  );
}

function Verdict({ ok }: { ok: boolean | null }) {
  if (ok === null) return null;
  return (
    <HStack className="items-center gap-1">
      <Icon as={ok ? Check : X} size="sm" className={ok ? 'text-success-700' : 'text-error-700'} />
      <Text size="xs" bold className={ok ? 'text-success-700' : 'text-error-700'}>{ok ? 'Richtig' : 'Falsch'}</Text>
    </HStack>
  );
}

const Row = ({ children, ok }: { children: React.ReactNode; ok: boolean | null }) => (
  <HStack className={`min-h-12 px-3 py-2.5 rounded-xl border items-center gap-3 ${ok === null ? 'border-outline-200 bg-background-0' : ok ? 'border-success-500 bg-success-50' : 'border-error-500 bg-error-50'}`}>
    <VStack className="flex-1 gap-0.5">{children}</VStack>
    <Verdict ok={ok} />
  </HStack>
);

/**
 * Antwort mit Lösung, schreibgeschützt: nach der Abgabe, für die Kursleitung (answer fehlt: nur die Lösung)
 * und beim Bewerten. Farbe immer mit Symbol und Wort.
 */
export function AnswerDetail({ question: q, answer }: { question: Question; answer?: Answer }) {
  if (q.kind === 'Cloze') {
    const given = parseGapAnswers(answer?.text);
    return (
      <VStack className="gap-2">
        <Text size="sm" className="text-typography-500">{`${q.prompt.split(GAP).length - 1} Lücken`}</Text>
        {q.options.map((o, i) => {
          const accepted = o.text.split('|').map((v) => v.trim()).filter(Boolean);
          const ok = answer ? accepted.some((a) => normalize(a) === normalize(given[i])) && !!normalize(given[i]) : null;
          return (
            <Row key={o.id} ok={ok}>
              <Text size="xs" className="text-typography-500">{`Lücke ${i + 1}`}</Text>
              {answer && <Text className="text-typography-900">{given[i]?.trim() || '(leer)'}</Text>}
              <Text size="sm" className="text-typography-600">{`${answer ? 'Richtig: ' : ''}${accepted.join(' oder ')}`}</Text>
            </Row>
          );
        })}
      </VStack>
    );
  }
  if (q.kind === 'Matching') {
    const given = parseMatches(answer?.text);
    return (
      <VStack className="gap-2">
        {q.options.map((o) => {
          const pair = splitPair(o.text);
          const ok = answer ? !!pair && normalize(given[o.id]) === normalize(pair.right) : null;
          return (
            <Row key={o.id} ok={ok}>
              <Text bold className="text-typography-900">{pair?.left ?? o.text}</Text>
              {answer && <Text className="text-typography-900">{`Deine Zuordnung: ${given[o.id] || '(leer)'}`}</Text>}
              <Text size="sm" className="text-typography-600">{`${answer ? 'Richtig: ' : '→ '}${pair?.right ?? ''}`}</Text>
            </Row>
          );
        })}
      </VStack>
    );
  }
  if (q.kind === 'Ordering') {
    const order = answer?.optionIds ?? [];
    return (
      <VStack className="gap-2">
        {q.options.map((o, i) => {
          const mine = answer ? q.options.find((x) => x.id === order[i]) : undefined;
          const ok = answer ? order[i] === o.id : null;
          return (
            <Row key={o.id} ok={ok}>
              <Text className="text-typography-900">{`${i + 1}. ${o.text}`}</Text>
              {answer && ok === false && <Text size="sm" className="text-typography-600">{`Du hattest: ${mine?.text ?? '(leer)'}`}</Text>}
            </Row>
          );
        })}
      </VStack>
    );
  }
  if (q.kind === 'FileUpload' || q.kind === 'Audio') {
    return (
      <VStack className="gap-2">
        {answer ? (
          answer.fileName ? (
            <FileAnswer name={answer.fileName} size={answer.fileSize} url={answer.fileUrl} audio={q.kind === 'Audio'} />
          ) : (
            <Text className="text-typography-700">(keine Datei abgegeben)</Text>
          )
        ) : (
          <Text className="text-typography-700">{q.kind === 'Audio' ? 'Teilnehmende nehmen eine Audio-Antwort auf oder laden eine Audiodatei hoch; du bewertest sie selbst.' : 'Teilnehmende laden eine Datei hoch; du bewertest sie selbst.'}</Text>
        )}
        {!!q.sampleAnswer && (
          <>
            <Text size="sm" bold className="text-typography-700">Hinweis zur Bewertung</Text>
            <Text className="text-typography-700">{q.sampleAnswer}</Text>
          </>
        )}
      </VStack>
    );
  }
  // Kurzantwort
  const accepted = q.options.flatMap((o) => o.text.split('|').map((v) => v.trim()).filter(Boolean));
  return (
    <VStack className="gap-2">
      {answer && (
        <>
          <Text size="sm" bold className="text-typography-700">Antwort</Text>
          <Text className="text-typography-900">{answer.text || '(keine Antwort)'}</Text>
        </>
      )}
      <Text size="sm" bold className="text-typography-700">Akzeptierte Antworten</Text>
      <Text className="text-typography-700">{accepted.join(' · ')}</Text>
      {!!q.sampleAnswer && (
        <>
          <Text size="sm" bold className="text-typography-700">Musterlösung</Text>
          <Text className="text-typography-700">{q.sampleAnswer}</Text>
        </>
      )}
    </VStack>
  );
}
