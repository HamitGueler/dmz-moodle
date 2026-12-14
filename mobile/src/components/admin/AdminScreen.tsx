import React from 'react';
import { Redirect, useRouter } from 'expo-router';
import { Segmented } from '../Chips';
import { Screen } from '../Layout';
import { useUser } from '../../auth/session';
import { useCircles } from '../../data/queries';
import { canAssignCircles } from '../../domain/rules';
import { AccountsPanel } from './AccountsPanel';
import { CirclesPanel } from './CirclesPanel';
import { ErrorLogPanel } from './ErrorLogPanel';
import { useIsWide } from '../../theme/useLayout';

export type AdminTab = 'kreise' | 'konten' | 'fehlerprotokoll';

const tabLabel: Record<AdminTab, string> = { kreise: 'Kreise', konten: 'Konten', fehlerprotokoll: 'Fehlerprotokoll' };

/**
 * Verwaltung (README, Abschnitt 3 „Navigation“): jeder Bereich hat seine Adresse
 * (/verwaltung/kreise, /verwaltung/kreise/{id}, /verwaltung/konten, /verwaltung/fehlerprotokoll).
 * Lehrkräfte sehen dieselbe Kreis-Ansicht wie Admins, aber ohne Konten und Fehlerprotokoll und
 * ohne Kreise anzulegen oder zu löschen.
 */
export function AdminScreen({ tab, circleId }: { tab: AdminTab; circleId?: string }) {
  const me = useUser();
  const router = useRouter();
  const wide = useIsWide();
  const circles = useCircles();
  const circleName = circleId ? (circles.data?.find((c) => c.id === circleId)?.name ?? 'Kreis') : undefined;
  if (!canAssignCircles(me.role)) return <Redirect href="/" />;
  const admin = me.role === 'Admin';
  if (!admin && tab !== 'kreise') return <Redirect href="/verwaltung/kreise" />;
  // Am Handy hat der einzelne Kreis eine eigene Seite mit „Zurück“ zur Liste.
  const circlePage = !wide && !!circleId;
  return (
    <Screen
      title={circlePage ? 'Kreis' : 'Verwaltung'}
      subtitle={circlePage ? undefined : admin ? 'Kreise, Konten und Fehlerprotokoll' : 'Kreise und Mitglieder'}
      onBack={circlePage ? () => router.replace('/verwaltung/kreise') : undefined}
      breadcrumbs={[
        { label: 'Verwaltung', href: '/verwaltung' },
        { label: tabLabel[tab], href: circleName ? `/verwaltung/${tab}` : undefined },
        ...(circleName ? [{ label: circleName }] : []),
      ]}
      narrow={false}
    >
      {admin && !circlePage && (
        <Segmented
          value={tab}
          onChange={(t: AdminTab) => router.replace(`/verwaltung/${t}`)}
          options={[
            { value: 'kreise', label: tabLabel.kreise },
            { value: 'konten', label: tabLabel.konten },
            { value: 'fehlerprotokoll', label: tabLabel.fehlerprotokoll },
          ]}
        />
      )}
      {tab === 'konten' ? (
        <AccountsPanel />
      ) : tab === 'fehlerprotokoll' ? (
        <ErrorLogPanel />
      ) : (
        <CirclesPanel selectedId={circleId} onSelect={(id) => (wide ? router.replace(`/verwaltung/kreise/${id}`) : router.push(`/verwaltung/kreise/${id}`))} />
      )}
    </Screen>
  );
}
