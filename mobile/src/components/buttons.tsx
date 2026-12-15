import React from 'react';
import type { LucideIcon } from 'lucide-react-native';
import { Button, ButtonIcon, ButtonSpinner, ButtonText } from './ui/button';
import { Icon } from './ui/icon';
import { Pressable } from './ui/pressable';
import { useIsWide } from '../theme/useLayout';

/**
 * Knopf-Varianten (README, Abschnitt 3): primär (Marineblau), sekundär (Rahmen),
 * gefährlich (Rot) und Symbolknopf, mit Screenreader-Namen. Höhe (README, Abschnitt 3 „Dichte“):
 * am Handy und Tablet immer 48 dp (Touch). Ab 900 px Breite (Maus) kompakter: lg 44, md 40, sm 36 px.
 */
type ActionProps = {
  label: string;
  onPress: () => void;
  icon?: LucideIcon;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  busy?: boolean;
  disabled?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
};

const wideHeight = { lg: 'h-11', md: 'h-10', sm: 'h-9 px-3' } as const;

export function ActionButton({ label, onPress, icon, variant = 'primary', busy, disabled, size = 'lg', className = '' }: ActionProps) {
  const wide = useIsWide();
  const style = {
    primary: { action: 'primary' as const, variant: 'solid' as const, cls: '', text: '' },
    secondary: { action: 'secondary' as const, variant: 'outline' as const, cls: 'border-outline-300 bg-background-0 data-[hover=true]:bg-secondary-50', text: 'text-typography-900' },
    danger: { action: 'negative' as const, variant: 'outline' as const, cls: 'border-error-300 bg-background-0', text: 'text-error-600' },
    ghost: { action: 'secondary' as const, variant: 'link' as const, cls: '', text: 'text-primary-500' },
  }[variant];
  return (
    <Button
      action={style.action}
      variant={style.variant}
      size={wide && size !== 'lg' ? 'sm' : 'md'}
      onPress={onPress}
      isDisabled={disabled || busy}
      accessibilityLabel={label}
      className={`rounded-lg px-4 gap-2 ${wide ? wideHeight[size] : 'h-12'} ${style.cls} ${className}`}
    >
      {busy ? <ButtonSpinner /> : icon ? <ButtonIcon as={icon} className={style.text} /> : null}
      <ButtonText className={style.text}>{label}</ButtonText>
    </Button>
  );
}

export function IconButton({ icon, label, onPress, disabled, tone = 'neutral' }: { icon: LucideIcon; label: string; onPress: () => void; disabled?: boolean; tone?: 'neutral' | 'danger' }) {
  const wide = useIsWide();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      className={`${wide ? 'w-9 h-9 rounded-lg' : 'w-12 h-12 rounded-full'} items-center justify-center data-[hover=true]:bg-secondary-100 data-[active=true]:bg-secondary-200 ${disabled ? 'opacity-40' : ''}`}
    >
      <Icon as={icon} size={wide ? 'sm' : 'md'} className={tone === 'danger' ? 'text-error-600' : 'text-typography-600'} />
    </Pressable>
  );
}
