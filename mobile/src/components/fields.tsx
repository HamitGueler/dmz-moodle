import { useIsWide } from '../theme/useLayout';
import React from 'react';
import { Platform, TextInputProps } from 'react-native';
import { ChevronDown, CircleAlert, Eye, EyeOff, Search } from 'lucide-react-native';
import {
  FormControl,
  FormControlError,
  FormControlErrorIcon,
  FormControlErrorText,
  FormControlHelper,
  FormControlHelperText,
  FormControlLabel,
  FormControlLabelText,
} from './ui/form-control';
import { Input, InputField, InputIcon, InputSlot } from './ui/input';
import { Pressable } from './ui/pressable';
import {
  Select,
  SelectBackdrop,
  SelectContent,
  SelectDragIndicator,
  SelectDragIndicatorWrapper,
  SelectIcon,
  SelectInput,
  SelectItem,
  SelectPortal,
  SelectScrollView,
  SelectTrigger,
} from './ui/select';
import { Text } from './ui/text';
import { Textarea, TextareaInput } from './ui/textarea';

/**
 * Formularfelder als gluestack-Kompositionen (FormControl + Input/Textarea/Select):
 * Beschriftung, Hilfetext und Fehlermeldung immer gleich angeordnet (README, Abschnitt 3).
 */

type FieldProps = Omit<TextInputProps, 'style'> & {
  label: string;
  error?: string;
  hint?: string;
  /** Einheit rechts im Feld, z. B. "€". */
  suffix?: string;
  multiline?: boolean;
};

/** Feldhöhe (README, Abschnitt 3 „Dichte“): am Handy 52 px (Touch), ab 900 px Breite 40 px. */
const fieldBox = (wide: boolean) => (wide ? 'rounded-lg h-10' : 'rounded-xl h-[52px]');

export function TextField({ label, error, hint, suffix, multiline, ...input }: FieldProps) {
  const wide = useIsWide();
  return (
    <FormControl isInvalid={!!error} size="md">
      <FormControlLabel className="mb-1.5">
        <FormControlLabelText className="text-typography-900 font-semibold text-sm">{label}</FormControlLabelText>
      </FormControlLabel>
      {multiline ? (
        <Textarea className={`bg-background-0 border-outline-200 min-h-24 ${wide ? 'rounded-lg' : 'rounded-xl'}`}>
          <TextareaInput {...input} accessibilityLabel={label} className={wide ? 'text-sm' : 'text-base'} />
        </Textarea>
      ) : (
        <Input variant="outline" size={wide ? 'md' : 'xl'} className={`bg-background-0 border-outline-200 ${fieldBox(wide)}`}>
          <InputField {...input} accessibilityLabel={label} className={wide ? 'text-sm' : 'text-base'} />
          {suffix && (
            <InputSlot className="pr-4">
              <Text bold className="text-typography-500">{suffix}</Text>
            </InputSlot>
          )}
        </Input>
      )}
      {error ? (
        <FormControlError className="mt-1">
          <FormControlErrorIcon as={CircleAlert} className="text-error-600" />
          <FormControlErrorText className="text-error-600 text-sm">{error}</FormControlErrorText>
        </FormControlError>
      ) : hint ? (
        <FormControlHelper className="mt-1">
          <FormControlHelperText className="text-typography-500">{hint}</FormControlHelperText>
        </FormControlHelper>
      ) : null}
    </FormControl>
  );
}

/**
 * Passwortfeld mit Augen-Symbol zum Anzeigen (Standard bei Anmeldeformularen).
 * Ohne Autokorrektur und Großschreibung; `autoComplete` steuert den Passwort-Manager.
 */
export function PasswordField({
  label,
  error,
  hint,
  autoComplete = 'password',
  ...input
}: Omit<TextInputProps, 'style' | 'secureTextEntry'> & { label: string; error?: string; hint?: string }) {
  const [visible, setVisible] = React.useState(false);
  const wide = useIsWide();
  return (
    <FormControl isInvalid={!!error} size="md">
      <FormControlLabel className="mb-1.5">
        <FormControlLabelText className="text-typography-900 font-semibold text-sm">{label}</FormControlLabelText>
      </FormControlLabel>
      <Input variant="outline" size={wide ? 'md' : 'xl'} className={`bg-background-0 border-outline-200 ${fieldBox(wide)}`}>
        <InputField
          {...input}
          secureTextEntry={!visible}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete={autoComplete}
          accessibilityLabel={label}
          className="text-base"
        />
        <InputSlot className="pr-1" accessible={false} accessibilityElementsHidden={false} importantForAccessibility="auto">
          <Pressable
            onPress={() => setVisible((v) => !v)}
            accessibilityRole="button"
            accessibilityLabel={visible ? 'Passwort verbergen' : 'Passwort anzeigen'}
            className={`${wide ? 'w-10 h-10' : 'w-12 h-12'} items-center justify-center rounded-full data-[active=true]:bg-secondary-100`}
          >
            <InputIcon as={visible ? EyeOff : Eye} className="text-typography-500" />
          </Pressable>
        </InputSlot>
      </Input>
      {error ? (
        <FormControlError className="mt-1">
          <FormControlErrorIcon as={CircleAlert} className="text-error-600" />
          <FormControlErrorText className="text-error-600 text-sm">{error}</FormControlErrorText>
        </FormControlError>
      ) : hint ? (
        <FormControlHelper className="mt-1">
          <FormControlHelperText className="text-typography-500">{hint}</FormControlHelperText>
        </FormControlHelper>
      ) : null}
    </FormControl>
  );
}

export type SelectOption<T> = { value: T; label: string; description?: string };

type SelectProps<T> = {
  label: string;
  value: T | null;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string;
  /** Kompakte Variante ohne sichtbares Label (Filterzeilen); Label bleibt für Screenreader. */
  inline?: boolean;
  /** Suchfeld über langen Listen (z. B. Mitglieder). Im Browser hilft die Tastatursuche der Auswahl. */
  searchable?: boolean;
};

/**
 * Auswahlfeld (ComboBox-Standard, CLAUDE.md): gluestack Select mit Actionsheet. Die
 * Beschreibung der gewählten Option steht als Hilfetext unter dem Feld.
 */
export function SelectField<T extends string | number>({ label, value, options, onChange, placeholder = 'Bitte auswählen', error, inline, searchable }: SelectProps<T>) {
  const selected = options.find((o) => o.value === value);
  const wide = useIsWide();
  const [query, setQuery] = React.useState('');
  const q = query.trim().toLowerCase();
  const shownOptions = searchable && q ? options.filter((o) => o.label.toLowerCase().includes(q) || o.value === value) : options;
  return (
    <FormControl isInvalid={!!error} className={inline ? 'flex-1' : undefined}>
      {!inline && (
        <FormControlLabel className="mb-1.5">
          <FormControlLabelText className="text-typography-900 font-semibold text-sm">{label}</FormControlLabelText>
        </FormControlLabel>
      )}
      <Select
        // Neu aufbauen, wenn sich der Wert von außen ändert (z. B. Monat nach Jahreswechsel),
        // damit die angezeigte Beschriftung stimmt.
        key={String(value)}
        selectedValue={value === null ? undefined : String(value)}
        initialLabel={selected?.label}
        onValueChange={(v) => {
          const next = options.find((o) => String(o.value) === v);
          setQuery('');
          if (next) onChange(next.value);
        }}
      >
        <SelectTrigger
          // Name am bedienbaren Element selbst, damit Screenreader „Arbeitsgruppe: Abend AG, Taste“ vorlesen.
          accessibilityLabel={`${label}: ${selected?.label ?? 'nicht ausgewählt'}`}
          variant={inline ? 'rounded' : 'outline'}
          size={wide ? 'md' : inline ? 'lg' : 'xl'}
          className={`bg-background-0 border-outline-200 ${wide ? 'rounded-lg h-10' : inline ? 'h-12' : 'rounded-xl h-[52px]'}`}
        >
          <SelectInput placeholder={placeholder} className={`flex-1 text-typography-900 ${inline || wide ? 'text-sm font-medium' : 'text-base'}`} />
          <SelectIcon as={ChevronDown} className="mr-3 text-secondary-900" />
        </SelectTrigger>
        <SelectPortal
          // Im Web ist das bediente Element ein natives <select>, das gluestack nur mit dem
          // Platzhalter („Bitte auswählen“) beschriftet. Screenreader sollen den Feldnamen hören.
          ref={(el: unknown) => {
            if (Platform.OS === 'web' && el instanceof Object && 'setAttribute' in el) {
              (el as { setAttribute(n: string, v: string): void }).setAttribute('aria-label', `${label}: ${selected?.label ?? 'nicht ausgewählt'}`);
            }
          }}
        >
          <SelectBackdrop />
          <SelectContent className="bg-background-50 pb-8">
            <SelectDragIndicatorWrapper>
              <SelectDragIndicator />
            </SelectDragIndicatorWrapper>
            <Text bold className="self-start px-4 pt-2 pb-1 text-typography-900">{label}</Text>
            {searchable && (
              <Input variant="outline" size="lg" className="mx-1 mb-2 h-12 rounded-xl bg-background-0 border-outline-200 self-stretch">
                <InputField value={query} onChangeText={setQuery} placeholder="Suchen …" accessibilityLabel={`${label} durchsuchen`} autoCorrect={false} />
              </Input>
            )}
            <SelectScrollView>
              {shownOptions.length === 0 && <Text className="px-4 py-3 text-typography-500">Keine Treffer</Text>}
              {shownOptions.map((o) => (
                <SelectItem
                  key={String(o.value)}
                  label={o.label}
                  value={String(o.value)}
                  className="min-h-12 rounded-xl data-[checked=true]:bg-secondary-200"
                  textStyle={{ className: 'text-base text-typography-900 data-[checked=true]:font-bold' }}
                />
              ))}
            </SelectScrollView>
          </SelectContent>
        </SelectPortal>
      </Select>
      {error ? (
        <FormControlError className="mt-1">
          <FormControlErrorIcon as={CircleAlert} className="text-error-600" />
          <FormControlErrorText className="text-error-600 text-sm">{error}</FormControlErrorText>
        </FormControlError>
      ) : !inline && selected?.description ? (
        <FormControlHelper className="mt-1">
          <FormControlHelperText className="text-typography-500">{selected.description}</FormControlHelperText>
        </FormControlHelper>
      ) : null}
    </FormControl>
  );
}

/**
 * Suchfeld mit Lupe, überall gleich hoch wie die anderen Felder (README, Abschnitt 3 „Dichte“):
 * am Handy 48 dp, ab 900 px 40 px. className setzt nur Breite/Flex (z. B. "flex-1 min-w-[220px]").
 */
export function SearchField({ value, onChangeText, placeholder, accessibilityLabel, className }: { value: string; onChangeText: (v: string) => void; placeholder: string; accessibilityLabel: string; className?: string }) {
  const wide = useIsWide();
  return (
    <Input variant="outline" size={wide ? 'md' : 'xl'} className={`bg-background-0 border-outline-200 ${wide ? 'h-10 rounded-lg' : 'h-12 rounded-xl'} ${className ?? ''}`}>
      <InputSlot className="pl-3">
        <InputIcon as={Search} className="text-typography-400" />
      </InputSlot>
      <InputField value={value} onChangeText={onChangeText} placeholder={placeholder} accessibilityLabel={accessibilityLabel} autoCapitalize="none" autoCorrect={false} className={wide ? 'text-sm' : 'text-base'} />
    </Input>
  );
}
