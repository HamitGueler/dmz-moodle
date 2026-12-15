import React, { useState } from 'react';
import { Check, Plus, Trash2 } from 'lucide-react-native';
import { SortableList } from '../Sortable';
import { ActionButton, IconButton } from '../buttons';
import { SelectField, TextField } from '../fields';
import { Banner, Panel } from '../Layout';
import { HStack } from '../ui/hstack';
import { Icon } from '../ui/icon';
import { Pressable } from '../ui/pressable';
import { Switch } from '../ui/switch';
import { Text } from '../ui/text';
import { VStack } from '../ui/vstack';
import { errorMessage } from '../../data/api';
import type { QuestionKind, QuizDetail, QuizInput } from '../../data/types';
import { questionKindLabel, splitDateTime } from '../../domain/format';
import { limits, parseDue, questionError, quizOptionLimits, quizOptionsError, quizTitleError } from '../../domain/validation';

import { isFileKind, isManualKind } from '../../domain/scoring';
import { QuestionImagePicker } from './QuestionImagePicker';
import { initialOptions, isSolutionKind, newKey as key, optionsToSend, SolutionFields, type OptionDraft, type QuestionDraft } from './QuestionAuthoring';

const trueFalse = (correctIsTrue: boolean): OptionDraft[] => [
  { key: key(), text: 'Wahr', correct: correctIsTrue },
  { key: key(), text: 'Falsch', correct: !correctIsTrue },
];

function newQuestion(kind: QuestionKind = 'SingleChoice'): QuestionDraft {
  const options =
    kind === 'TrueFalse' ? trueFalse(true) : kind === 'Text' || isFileKind(kind) ? [] : isSolutionKind(kind) ? initialOptions(kind) : [{ key: key(), text: '', correct: true }, { key: key(), text: '', correct: false }];
  return { key: key(), kind, prompt: '', points: kind === 'Text' || kind === 'FileUpload' || kind === 'Audio' ? '3' : '1', options, sampleAnswer: '', imageId: null, imageUrl: null };
}

function fromQuiz(q: QuizDetail): QuestionDraft[] {
  return q.questions.map((x) => ({
    key: key(),
    kind: x.kind,
    prompt: x.prompt,
    points: String(x.points),
    options: x.options.map((o) => ({ key: key(), text: o.text, correct: !!o.isCorrect })),
    sampleAnswer: x.sampleAnswer ?? '',
    imageId: x.imageId,
    imageUrl: x.imageUrl,
  }));
}

const kindOptions = (['SingleChoice', 'MultipleChoice', 'TrueFalse', 'Text', 'Cloze', 'Matching', 'Ordering', 'ShortAnswer', 'FileUpload', 'Audio'] as const).map((k) => ({
  value: k,
  label: questionKindLabel[k],
  description: {
    SingleChoice: 'Genau eine Antwort ist richtig; wird automatisch bewertet.',
    MultipleChoice: 'Eine oder mehrere Antworten sind richtig; volle Punkte nur, wenn alle richtigen und keine falsche gewählt sind.',
    TrueFalse: 'Aussage ist wahr oder falsch; wird automatisch bewertet.',
    Text: 'Freie Antwort; du bewertest sie selbst.',
    Cloze: 'Text mit Lücken (___); wird automatisch bewertet, anteilig nach richtigen Lücken.',
    Matching: 'Paare zuordnen; wird automatisch bewertet, anteilig nach richtigen Paaren.',
    Ordering: 'Einträge in die richtige Reihenfolge bringen; volle Punkte nur bei ganz richtiger Reihenfolge.',
    ShortAnswer: 'Kurze Antwort; passt sie zu einer akzeptierten Schreibweise, gibt es volle Punkte, sonst bewertest du selbst.',
    FileUpload: 'Hausaufgabe: Teilnehmende laden eine Datei hoch; du bewertest sie selbst.',
    Audio: 'Teilnehmende nehmen eine Audio-Antwort auf oder laden eine Audiodatei hoch; du bewertest sie selbst.',
  }[k],
}));

/**
 * Quiz anlegen oder ändern (README, Abschnitt 5 „Quizze“): Titel, Pflicht, Frist, Sichtbarkeit und Fragen
 * (Single Choice, Multiple Choice, Wahr/Falsch, Textaufgabe). Nach der ersten Abgabe sind die Fragen fest.
 */
export function QuizEditor({ initial, submitLabel, onSubmit, onCancel }: { initial?: QuizDetail; submitLabel: string; onSubmit: (input: QuizInput) => Promise<unknown>; onCancel: () => void }) {
  const locked = !!initial?.hasSubmissions;
  const due = initial?.dueAt ? splitDateTime(initial.dueAt) : null;
  const [title, setTitle] = useState(initial?.title ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [required, setRequired] = useState(initial?.required ?? true);
  const [visible, setVisible] = useState(initial?.visible ?? true);
  const [hasDue, setHasDue] = useState(!!due);
  const [dueDate, setDueDate] = useState(due?.date ?? '');
  const [dueTime, setDueTime] = useState(due?.time ?? '18:00');
  const [hasLimit, setHasLimit] = useState(initial?.timeLimitMinutes != null);
  const [limit, setLimit] = useState(String(initial?.timeLimitMinutes ?? 30));
  const [shuffle, setShuffle] = useState(initial?.shuffleQuestions ?? false);
  const [attempts, setAttempts] = useState(initial?.maxAttempts ?? 1);
  const [hasPass, setHasPass] = useState(initial?.passPercent != null);
  const [pass, setPass] = useState(String(initial?.passPercent ?? 50));
  const [afterDue, setAfterDue] = useState(initial?.resultAfterDue ?? false);
  const [questions, setQuestions] = useState<QuestionDraft[]>(() => (initial ? fromQuiz(initial) : [newQuestion()]));
  const [errors, setErrors] = useState<{ title?: string; due?: string; options?: string; questions?: string; form?: string }>({});
  const [busy, setBusy] = useState(false);

  const update = (k: string, change: Partial<QuestionDraft>) => setQuestions((qs) => qs.map((q) => (q.key === k ? { ...q, ...change } : q)));
  const reorder = (keys: string[]) => setQuestions((qs) => keys.map((k) => qs.find((q) => q.key === k)!).filter(Boolean));

  const save = async () => {
    const next: typeof errors = {};
    next.title = quizTitleError(title);
    let dueAt: string | null = null;
    if (hasDue) {
      const parsed = parseDue(dueDate, dueTime);
      if ('error' in parsed) next.due = parsed.error;
      else dueAt = parsed.iso;
    }
    const options = {
      timeLimitMinutes: hasLimit ? Number(limit) : null,
      shuffleQuestions: shuffle,
      maxAttempts: attempts,
      passPercent: hasPass ? Number(pass) : null,
      resultAfterDue: afterDue && hasDue,
    };
    next.options = Number.isFinite(options.timeLimitMinutes ?? 0) && Number.isFinite(options.passPercent ?? 0) ? quizOptionsError({ ...options, dueAt }) : 'Zeitlimit und Bestehensgrenze müssen Zahlen sein.';
    const input: QuizInput = { title: title.trim(), description: description.trim(), required, visible, dueAt, questions: null, ...options };
    if (!locked) {
      if (questions.length === 0) next.questions = 'Bitte mindestens eine Frage anlegen.';
      input.questions = questions.map((q) => ({
        kind: q.kind,
        prompt: q.prompt.trim(),
        points: Number(q.points),
        options: q.kind === 'Text' || isFileKind(q.kind) ? [] : optionsToSend(q),
        sampleAnswer: isManualKind(q.kind) ? q.sampleAnswer.trim() || null : null,
        imageId: q.imageId,
      }));
      next.questions ??= input.questions.map((q, i) => questionError(i + 1, q.kind, q.prompt, Number.isFinite(q.points) ? q.points : -1, q.options ?? [])).find(Boolean);
    }
    setErrors(next);
    if (next.title || next.due || next.options || next.questions) return;
    setBusy(true);
    try {
      await onSubmit(input);
    } catch (e) {
      setErrors({ form: errorMessage(e) });
      setBusy(false);
    }
  };

  return (
    <VStack className="gap-4">
      <Panel className="p-4 gap-4">
        <TextField label="Titel" value={title} onChangeText={setTitle} maxLength={limits.quizTitleMax} placeholder="z. B. Wiederholung Woche 1" error={errors.title} />
        <TextField label="Hinweis für Teilnehmende (optional)" value={description} onChangeText={setDescription} maxLength={limits.quizDescriptionMax} multiline />
        <ToggleRow label="Pflicht" hint="Pflichtquizze sind für Teilnehmende markiert." value={required} onChange={setRequired} />
        <ToggleRow label="Für Teilnehmende sichtbar" hint="Ausgeblendete Quizze siehst nur du." value={visible} onChange={setVisible} />
        <ToggleRow label="Mit Frist" hint="Nach der Frist ist keine Abgabe mehr möglich." value={hasDue} onChange={setHasDue} />
        {hasDue && (
          <HStack className="gap-3 flex-wrap">
            <VStack className="flex-1 min-w-[160px]">
              <TextField label="Datum" value={dueDate} onChangeText={setDueDate} placeholder="TT.MM.JJJJ" keyboardType="numbers-and-punctuation" maxLength={10} />
            </VStack>
            <VStack className="w-36">
              <TextField label="Uhrzeit" value={dueTime} onChangeText={setDueTime} placeholder="HH:MM" keyboardType="numbers-and-punctuation" maxLength={5} />
            </VStack>
          </HStack>
        )}
        {!!errors.due && <Text size="sm" className="text-error-600">{errors.due}</Text>}
      </Panel>

      <Panel className="p-4 gap-4">
        <VStack className="gap-1">
          <Text bold className="text-typography-900">Abschlusstest-Optionen</Text>
          <Text size="sm" className="text-typography-500">Optional: Zeitlimit, Versuche, Bestehensgrenze. Ohne Auswahl ist das Quiz ein einfaches Quiz mit einem Versuch.</Text>
        </VStack>
        <ToggleRow label="Mit Zeitlimit" hint="Die Zeit läuft ab „Test starten“; danach wird automatisch abgegeben." value={hasLimit} onChange={setHasLimit} />
        {hasLimit && (
          <VStack className="w-44">
            <TextField label="Minuten" value={limit} onChangeText={setLimit} keyboardType="number-pad" maxLength={3} placeholder={`1–${quizOptionLimits.timeLimitMax}`} />
          </VStack>
        )}
        <ToggleRow label="Fragen mischen" hint="Jede Person sieht die Fragen in anderer Reihenfolge." value={shuffle} onChange={setShuffle} />
        <SelectField
          label="Versuche"
          value={attempts}
          onChange={setAttempts}
          options={Array.from({ length: quizOptionLimits.attemptsMax }, (_, i) => ({ value: i + 1, label: i === 0 ? 'Ein Versuch' : `${i + 1} Versuche (bester zählt)` }))}
        />
        {attempts > 1 && <Text size="sm" className="text-typography-500">Lösungen sehen Teilnehmende erst nach dem letzten Versuch.</Text>}
        <ToggleRow label="Mit Bestehensgrenze" hint="Zeigt „Bestanden“ oder „Nicht bestanden“." value={hasPass} onChange={setHasPass} />
        {hasPass && (
          <VStack className="w-44">
            <TextField label="Prozent der Punkte" value={pass} onChangeText={setPass} keyboardType="number-pad" maxLength={3} placeholder="1–100" />
          </VStack>
        )}
        <ToggleRow label="Ergebnis erst nach der Frist" hint={hasDue ? 'Punkte und Lösungen erscheinen erst, wenn die Frist abgelaufen ist.' : 'Braucht eine Frist (oben einschalten).'} value={afterDue && hasDue} onChange={setAfterDue} />
        {!!errors.options && <Text size="sm" className="text-error-600">{errors.options}</Text>}
      </Panel>

      {locked ? (
        <Banner tone="info" title="Fragen sind fest">
          Es gibt schon Abgaben. Damit Bewertungen stimmen, lassen sich die Fragen nicht mehr ändern. Titel, Hinweis, Pflicht, Frist und Sichtbarkeit schon.
        </Banner>
      ) : (
        <VStack className="gap-3">
          <SortableList
            items={questions.map((q) => ({ ...q, id: q.key }))}
            label={(q) => `Frage ${questions.findIndex((x) => x.key === q.key) + 1}`}
            onMove={reorder}
            gap={12}
            renderItem={(q, i, handle) => (
              <QuestionEditor
                index={i}
                question={q}
                count={questions.length}
                handle={handle}
                onChange={(change) => update(q.key, change)}
                onRemove={() => setQuestions((qs) => qs.filter((x) => x.key !== q.key))}
              />
            )}
          />
          {questions.length < limits.questionsMax && (
            <ActionButton label="Frage hinzufügen" icon={Plus} variant="secondary" className="self-start" onPress={() => setQuestions((qs) => [...qs, newQuestion()])} />
          )}
          {!!errors.questions && <Banner tone="danger">{errors.questions}</Banner>}
        </VStack>
      )}

      {!!errors.form && <Banner tone="danger" title="Nicht gespeichert">{errors.form}</Banner>}
      <HStack className="gap-3 justify-end">
        <ActionButton label="Abbrechen" variant="secondary" onPress={onCancel} />
        <ActionButton label={submitLabel} onPress={save} busy={busy} />
      </HStack>
    </VStack>
  );
}

function ToggleRow({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <HStack className="items-center gap-3 min-h-12">
      <VStack className="flex-1">
        <Text bold size="sm" className="text-typography-900">{label}</Text>
        <Text size="sm" className="text-typography-500">{hint}</Text>
      </VStack>
      <Switch value={value} onValueChange={onChange} accessibilityLabel={label} />
    </HStack>
  );
}

function QuestionEditor({
  index,
  question: q,
  count,
  handle,
  onChange,
  onRemove,
}: {
  index: number;
  question: QuestionDraft;
  count: number;
  handle: React.ReactNode;
  onChange: (change: Partial<QuestionDraft>) => void;
  onRemove: () => void;
}) {
  const n = index + 1;
  const setKind = (kind: QuestionKind) => {
    if (kind === q.kind) return;
    const options =
      kind === 'TrueFalse'
        ? trueFalse(true)
        : kind === 'Text' || isFileKind(kind)
          ? []
          : isSolutionKind(kind)
            ? isSolutionKind(q.kind) && q.kind !== 'Cloze' && kind !== 'Cloze' ? q.options.map((o) => ({ ...o, correct: true })) : newQuestion(kind).options
            : q.kind === 'SingleChoice' || q.kind === 'MultipleChoice'
            ? // Bei Single Choice bleibt höchstens eine richtige Antwort markiert.
              q.options.map((o, i) => ({ ...o, correct: kind === 'SingleChoice' ? i === q.options.findIndex((x) => x.correct) : o.correct }))
            : newQuestion(kind).options;
    onChange({ kind, options });
  };
  const setOption = (k: string, change: Partial<OptionDraft>) => onChange({ options: q.options.map((o) => (o.key === k ? { ...o, ...change } : o)) });
  const markCorrect = (k: string) =>
    onChange({ options: q.options.map((o) => (q.kind === 'MultipleChoice' ? (o.key === k ? { ...o, correct: !o.correct } : o) : { ...o, correct: o.key === k })) });

  return (
    <Panel className="p-4 gap-3">
      <HStack className="items-center gap-2">
        {count > 1 && handle}
        <Text bold className="flex-1 text-typography-900">Frage {n}</Text>
        <IconButton icon={Trash2} tone="danger" label={`Frage ${n} löschen`} disabled={count === 1} onPress={onRemove} />
      </HStack>
      <HStack className="gap-3 flex-wrap">
        <VStack className="flex-1 min-w-[200px]">
          <SelectField<QuestionKind> label={`Fragetyp von Frage ${n}`} value={q.kind} options={kindOptions} onChange={setKind} />
        </VStack>
        <VStack className="w-28">
          <TextField label="Punkte" value={q.points} onChangeText={(points) => onChange({ points: points.replace(/[^0-9]/g, '') })} keyboardType="number-pad" maxLength={3} />
        </VStack>
      </HStack>
      <TextField label={`Frage ${n}`} value={q.prompt} onChangeText={(prompt) => onChange({ prompt })} maxLength={limits.questionPromptMax} multiline placeholder="Was möchtest du fragen?" />

      {q.kind === 'TrueFalse' && (
        <SelectField<'true' | 'false'>
          label="Richtige Antwort"
          value={q.options[0]?.correct ? 'true' : 'false'}
          options={[
            { value: 'true', label: 'Wahr' },
            { value: 'false', label: 'Falsch' },
          ]}
          onChange={(v) => onChange({ options: trueFalse(v === 'true') })}
        />
      )}

      {(q.kind === 'SingleChoice' || q.kind === 'MultipleChoice') && (
        <VStack className="gap-2">
          <Text size="sm" className="text-typography-600">
            {q.kind === 'SingleChoice' ? 'Antworten eingeben und die richtige markieren.' : 'Antworten eingeben und alle richtigen markieren.'}
          </Text>
          {q.options.map((o, i) => (
            <HStack key={o.key} className="items-end gap-2">
              <Pressable
                onPress={() => markCorrect(o.key)}
                accessibilityRole={q.kind === 'MultipleChoice' ? 'checkbox' : 'radio'}
                accessibilityState={{ checked: o.correct }}
                accessibilityLabel={`Antwort ${i + 1} ist richtig`}
                className={`w-12 h-[52px] rounded-xl border items-center justify-center ${o.correct ? 'bg-success-50 border-success-500' : 'bg-background-0 border-outline-200'} data-[focus-visible=true]:border-primary-500`}
              >
                <Icon as={Check} size="md" className={o.correct ? 'text-success-700' : 'text-typography-300'} />
              </Pressable>
              <VStack className="flex-1">
                <TextField label={`Antwort ${i + 1}`} value={o.text} onChangeText={(text) => setOption(o.key, { text })} maxLength={limits.optionTextMax} />
              </VStack>
              <IconButton icon={Trash2} label={`Antwort ${i + 1} entfernen`} disabled={q.options.length <= 2} onPress={() => onChange({ options: q.options.filter((x) => x.key !== o.key) })} />
            </HStack>
          ))}
          {q.options.length < limits.optionsMax && (
            <ActionButton
              label="Antwort hinzufügen"
              icon={Plus}
              variant="secondary"
              size="md"
              className="self-start"
              onPress={() => onChange({ options: [...q.options, { key: key(), text: '', correct: false }] })}
            />
          )}
        </VStack>
      )}

      <QuestionImagePicker n={n} imageUrl={q.imageUrl} onChange={(image) => onChange({ imageId: image?.id ?? null, imageUrl: image?.url ?? null })} />

      {isSolutionKind(q.kind) && <SolutionFields question={q} n={n} onChange={onChange} />}

      {(q.kind === 'FileUpload' || q.kind === 'Audio') && (
        <TextField
          label="Hinweis zur Bewertung (optional)"
          hint="Sehen Teilnehmende erst nach ihrer Abgabe."
          value={q.sampleAnswer}
          onChangeText={(sampleAnswer) => onChange({ sampleAnswer })}
          maxLength={limits.answerTextMax}
          multiline
        />
      )}

      {q.kind === 'Text' && (
        <TextField
          label="Musterlösung (optional)"
          hint="Sehen Teilnehmende erst nach ihrer Abgabe; hilft dir beim Bewerten."
          value={q.sampleAnswer}
          onChangeText={(sampleAnswer) => onChange({ sampleAnswer })}
          maxLength={limits.answerTextMax}
          multiline
        />
      )}
    </Panel>
  );
}
