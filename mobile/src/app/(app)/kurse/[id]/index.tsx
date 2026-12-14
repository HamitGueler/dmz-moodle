import React, { useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Archive, ArchiveRestore, Pencil, Send, Trash2, Undo2 } from 'lucide-react-native';
import { ActionButton } from '../../../../components/buttons';
import { Segmented } from '../../../../components/Chips';
import { CourseHero } from '../../../../components/course/CourseHero';
import { MembersPanel } from '../../../../components/course/MembersPanel';
import { SectionList } from '../../../../components/course/SectionList';
import { ConfirmDialog, useNotify } from '../../../../components/feedback';
import { Banner, Screen } from '../../../../components/Layout';
import { ErrorState, LoadingList } from '../../../../components/states';
import { HStack } from '../../../../components/ui/hstack';
import { useUser } from '../../../../auth/session';
import { ApiError, errorMessage } from '../../../../data/api';
import { useCourse, useCourseActions } from '../../../../data/queries';
import type { CourseStatus } from '../../../../data/types';

type Pending = { kind: 'status'; status: CourseStatus; title: string; message: string; confirm: string } | { kind: 'delete' } | null;

/** Kursseite: Kopf, Verwaltungsaktionen, Reiter „Inhalte“ und „Teilnehmende“. */
export default function CourseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const user = useUser();
  const notify = useNotify();
  const course = useCourse(id);
  const actions = useCourseActions(course.data);
  const [tab, setTab] = useState<'content' | 'members'>('content');
  const [pending, setPending] = useState<Pending>(null);
  const back = () => (router.canGoBack() ? router.back() : router.replace('/kurse'));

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
    <Screen title={c?.title ?? 'Kurs'} onBack={back} narrow={false} onRefresh={() => course.refetch()} refreshing={course.isRefetching}>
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
            {c.permissions.canManage && (
              <HStack className="gap-2 flex-wrap">
                {c.status === 'Draft' && (
                  <ActionButton
                    label="Veröffentlichen"
                    icon={Send}
                    onPress={() => setPending({ kind: 'status', status: 'Published', title: 'Kurs veröffentlichen?', message: 'Eingeschriebene Teilnehmende sehen den Kurs danach, und der Kursschlüssel funktioniert.', confirm: 'Veröffentlichen' })}
                  />
                )}
                {c.permissions.canEditContent && <ActionButton label="Bearbeiten" icon={Pencil} variant="secondary" onPress={() => router.push(`/kurse/${c.id}/bearbeiten`)} />}
                {c.status === 'Published' && (
                  <>
                    <ActionButton label="Zurück zu Entwurf" icon={Undo2} variant="secondary" onPress={() => runStatus('Draft', 'Kurs ist wieder ein Entwurf')} />
                    <ActionButton
                      label="Archivieren"
                      icon={Archive}
                      variant="secondary"
                      onPress={() => setPending({ kind: 'status', status: 'Archived', title: 'Kurs archivieren?', message: 'Der Kurs bleibt für Teilnehmende lesbar, kann aber nicht mehr bearbeitet werden. Du kannst ihn jederzeit wiederherstellen.', confirm: 'Archivieren' })}
                    />
                  </>
                )}
                {c.status === 'Draft' && <ActionButton label="Archivieren" icon={Archive} variant="secondary" onPress={() => runStatus('Archived', 'Kurs archiviert')} />}
                {c.status === 'Archived' && <ActionButton label="Wiederherstellen" icon={ArchiveRestore} variant="secondary" onPress={() => runStatus('Draft', 'Kurs wiederhergestellt (Entwurf)')} />}
                {c.permissions.canDelete && <ActionButton label="Löschen" icon={Trash2} variant="danger" onPress={() => setPending({ kind: 'delete' })} />}
              </HStack>
            )}
            {c.status === 'Draft' && c.permissions.canManage && <Banner tone="warning">Entwurf: nur für die Kursleitung sichtbar.</Banner>}
            {c.status === 'Archived' && <Banner tone="info">Dieser Kurs ist archiviert und kann nur gelesen werden.</Banner>}

            <Segmented
              options={[
                { value: 'content', label: `Inhalte (${c.sections.length})` },
                { value: 'members', label: 'Teilnehmende' },
              ]}
              value={tab}
              onChange={setTab}
            />
            {tab === 'content' ? (
              <SectionList course={c} actions={actions} />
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
