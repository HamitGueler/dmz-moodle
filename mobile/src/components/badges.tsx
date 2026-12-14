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

export function Tag({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'accent' }) {
  return (
    <Badge className={`${tone === 'accent' ? 'bg-tertiary-100' : 'bg-secondary-100'} rounded-full px-2.5 py-0.5 self-start`}>
      <BadgeText className={`${tone === 'accent' ? 'text-tertiary-800' : 'text-typography-700'} normal-case font-medium text-xs`}>{label}</BadgeText>
    </Badge>
  );
}
