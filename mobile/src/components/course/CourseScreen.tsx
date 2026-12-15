import React, { useState } from 'react';
import { useRouter } from 'expo-router';
import { Archive, ArchiveRestore, Copy, Pencil, Send, Trash2, Undo2 } from 'lucide-react-native';
import { ActionMenu, type MenuAction } from '../ActionMenu';
import { ActionButton } from '../buttons';
import { CopyCourseDialog } from './CopyCourseDialog';
import { Segmented } from '../Chips';
import { CourseHero } from './CourseHero';
import { MembersPanel } from './MembersPanel';
import { SectionList } from './SectionList';
import { ConfirmDialog, useNotify } from '../feedback';
import { Banner, Screen } from '../Layout';
import { ErrorState, LoadingList } from '../states';
import { HStack } from '../ui/hstack';
import { useUser } from '../../auth/session';
import { ApiError, errorMessage } from '../../data/api';
import { useCourseActions } from '../../data/queries';
import type { CourseDetail, CourseStatus } from '../../data/types';
import { useIsWide } from '../../theme/useLayout';
import { useCourseRoute, useUp } from '../../navigation/courseRoute';
import { NoticeList } from '../notices/NoticeList';
import { coursePath } from '../../domain/paths';

type Pending = { kind: 'status'; status: CourseStatus; title: string; message: string; confirm: string } | { kind: 'delete' } | { kind: 'copy' } | null;
type Action = MenuAction & { primary?: boolean };

export type CourseTab = 'inhalte' | 'teilnehmende';

/**
 * Kursseite: Kopf, Verwaltungsaktionen, Reiter „Inhalte“ (/kurse/{id}) und „Teilnehmende“
 * (/kurse/{id}/teilnehmende). Jeder Reiter hat seine eigene Adresse (README, Abschnitt 3 „Navigation“).
 */
export function CourseScreen({ tab }: { tab: CourseTab }) {
  const { course, base } = useCourseRoute();
  const router = useRouter();
  const user = useUser();
  const notify = useNotify();
  const actions = useCourseActions(course.data);
  const [pending, setPending] = useState<Pending>(null);
  const wide = useIsWide();
  const back = useUp('/kurse');

  const c = course.data;
  const runStatus = async (status: CourseStatus, success: string) => {
    try {
      await actions.setStatus.mutateAsync(status);
      notify('success', success);
    } catch (e) {
      notify('error', 'Nicht möglich', errorMessage(e));
    }
  };

  return (
    <Screen
      title={c?.title ?? 'Kurs'}
      onBack={back}
      breadcrumbs={[
        { label: 'Kurse', href: '/kurse' },
        { label: c?.title ?? 'Kurs', href: base },
        ...(tab === 'teilnehmende' ? [{ label: 'Teilnehmende' }] : []),
      ]}
      narrow={false} onRefresh={() => course.refetch()} refreshing={course.isRefetching}>
      {course.isPending ? (
        <LoadingList rows={3} />
      ) : course.isError ? (
        <ErrorState
          error={course.error}
          title={course.error instanceof ApiError && course.error.status === 404 ? 'Kurs nicht gefunden' : 'Laden fehlgeschlagen'}
          onRetry={() => course.refetch()}
        />
      ) : (
        c && (
          <>
            <CourseHero course={c} />
            {c.permissions.canManage && <CourseActions actions={courseActions(c, router, runStatus, setPending)} wide={wide} />}
            {c.status === 'Draft' && c.permissions.canManage && <Banner tone="warning">Entwurf: nur für die Kursleitung sichtbar.</Banner>}
            {c.status === 'Archived' && <Banner tone="info">Dieser Kurs ist archiviert und kann nur gelesen werden.</Banner>}

            <Segmented
              options={[
                { value: 'inhalte', label: `Inhalte (${c.sections.length})` },
                { value: 'teilnehmende', label: 'Teilnehmende' },
              ]}
              value={tab}
              onChange={(t: CourseTab) => router.replace(t === 'inhalte' ? base : `${base}/teilnehmende`)}
            />
            {tab === 'inhalte' ? (
              <>
                <NoticeList target={{ courseId: c.id }} canPost={c.permissions.canEditContent} placeholder="Samstag fällt der Unterricht aus" />
                <SectionList course={c} actions={actions} />
              </>
            ) : (
              <MembersPanel course={c} actions={actions} currentUserId={user.id} onLeft={() => router.replace('/kurse')} />
            )}

            <ConfirmDialog
              isOpen={pending?.kind === 'status'}
              title={pending?.kind === 'status' ? pending.title : ''}
              message={pending?.kind === 'status' ? pending.message : ''}
              confirmLabel={pending?.kind === 'status' ? pending.confirm : ''}
              onConfirm={() => pending?.kind === 'status' && runStatus(pending.status, pending.status === 'Published' ? 'Kurs veröffentlicht' : 'Kurs archiviert')}
              onClose={() => setPending(null)}
            />
            {pending?.kind === 'copy' && (
            <CopyCourseDialog
              course={c}
              isOpen
              onClose={() => setPending(null)}
              onCopy={async (input) => {
                const copy = await actions.copy.mutateAsync(input);
                notify('success', 'Kopie angelegt', 'Die Kopie ist ein Entwurf.');
                router.push(coursePath(copy));
              }}
            />
            )}
            <ConfirmDialog
              isOpen={pending?.kind === 'delete'}
              title="Kurs endgültig löschen?"
              message={`„${c.title}“ wird mit allen Abschnitten und Einschreibungen gelöscht. Das lässt sich nicht rückgängig machen.`}
              confirmLabel="Endgültig löschen"
              destructive
              onConfirm={async () => {
                try {
                  await actions.remove.mutateAsync();
                  notify('success', 'Kurs gelöscht');
                  router.replace('/kurse');
                } catch (e) {
                  notify('error', 'Nicht gelöscht', errorMessage(e));
                }
              }}
              onClose={() => setPending(null)}
            />
          </>
        )
      )}
    </Screen>
  );
}

/** Verwaltungsaktionen je nach Status; die erste mit primary ist am Handy sichtbar, der Rest unter „Mehr“. */
function courseActions(
  c: CourseDetail,
  router: { push: (href: `/kurse/${string}`) => void },
  runStatus: (status: CourseStatus, success: string) => void,
  setPending: (p: Pending) => void,
): Action[] {
  const list: Action[] = [];
  if (c.status === 'Draft')
    list.push({
      label: 'Veröffentlichen',
      icon: Send,
      primary: true,
      onPress: () => setPending({ kind: 'status', status: 'Published', title: 'Kurs veröffentlichen?', message: 'Die Zielgruppe sieht den Kurs danach, und der Kursschlüssel funktioniert.', confirm: 'Veröffentlichen' }),
    });
  if (c.permissions.canEditContent) list.push({ label: 'Bearbeiten', icon: Pencil, primary: c.status !== 'Draft', onPress: () => router.push(`${coursePath(c)}/bearbeiten`) });
  if (c.permissions.canCopy) list.push({ label: 'Kopieren', icon: Copy, onPress: () => setPending({ kind: 'copy' }) });
  if (c.status === 'Published') {
    list.push({ label: 'Zurück zu Entwurf', icon: Undo2, onPress: () => runStatus('Draft', 'Kurs ist wieder ein Entwurf') });
    list.push({
      label: 'Archivieren',
      icon: Archive,
      onPress: () => setPending({ kind: 'status', status: 'Archived', title: 'Kurs archivieren?', message: 'Der Kurs bleibt für Teilnehmende lesbar, kann aber nicht mehr bearbeitet werden. Du kannst ihn jederzeit wiederherstellen.', confirm: 'Archivieren' }),
    });
  }
  if (c.status === 'Draft') list.push({ label: 'Archivieren', icon: Archive, onPress: () => runStatus('Archived', 'Kurs archiviert') });
  if (c.status === 'Archived') list.push({ label: 'Wiederherstellen', icon: ArchiveRestore, primary: true, onPress: () => runStatus('Draft', 'Kurs wiederhergestellt (Entwurf)') });
  if (c.permissions.canDelete) list.push({ label: 'Löschen', icon: Trash2, tone: 'danger', onPress: () => setPending({ kind: 'delete' }) });
  return list;
}

function CourseActions({ actions, wide }: { actions: Action[]; wide: boolean }) {
  const variant = (a: Action, i: number) => (a.tone === 'danger' ? 'danger' : i === 0 && a.primary ? 'primary' : 'secondary');
  if (wide)
    return (
      <HStack className="gap-2 flex-wrap">
        {actions.map((a, i) => (
          <ActionButton key={a.label} label={a.label} icon={a.icon} variant={variant(a, i)} onPress={a.onPress} />
        ))}
      </HStack>
    );
  const primary = actions.find((a) => a.primary);
  const rest = actions.filter((a) => a !== primary);
  return (
    <HStack className="gap-2">
      {primary && <ActionButton label={primary.label} icon={primary.icon} onPress={primary.onPress} className="flex-1" />}
      <ActionMenu actions={rest} />
    </HStack>
  );
}
