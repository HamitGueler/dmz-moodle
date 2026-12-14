import React from 'react';
import type { CourseStatus } from '../data/types';
import { statusLabel } from '../domain/format';
import { Badge, BadgeText } from './ui/badge';

const statusStyle: Record<CourseStatus, { bg: string; fg: string }> = {
  Draft: { bg: 'bg-warning-50', fg: 'text-warning-700' },
  Published: { bg: 'bg-success-50', fg: 'text-success-700' },
  Archived: { bg: 'bg-secondary-200', fg: 'text-typography-600' },
};

export function StatusBadge({ status }: { status: CourseStatus }) {
  const s = statusStyle[status];
  return (
    <Badge className={`${s.bg} rounded-full px-2.5 py-0.5 self-start`} accessibilityLabel={`Status: ${statusLabel[status]}`}>
      <BadgeText className={`${s.fg} normal-case font-semibold text-xs`}>{statusLabel[status]}</BadgeText>
    </Badge>
  );
}

const tagTones = {
  neutral: ['bg-secondary-100', 'text-typography-700'],
  accent: ['bg-tertiary-100', 'text-tertiary-800'],
  success: ['bg-success-50', 'text-success-700'],
  warning: ['bg-warning-50', 'text-warning-800'],
  danger: ['bg-error-50', 'text-error-700'],
} as const;

export type TagTone = keyof typeof tagTones;

export function Tag({ label, tone = 'neutral' }: { label: string; tone?: TagTone }) {
  const [bg, fg] = tagTones[tone];
  return (
    <Badge className={`${bg} rounded-full px-2.5 py-0.5 self-start`}>
      <BadgeText className={`${fg} normal-case font-medium text-xs`}>{label}</BadgeText>
    </Badge>
  );
}
