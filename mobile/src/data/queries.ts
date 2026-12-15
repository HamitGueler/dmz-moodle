import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useApi } from '../auth/session';
import type { NoticeInput, AnswerInput, CopyCourseInput, CourseDetail, CourseInput, CourseRole, CourseStatus, MaterialInput, QuizDetail, QuizInput, SectionInput, UploadFile, UserRole } from './types';

/**
 * Datenzugriff mit TanStack Query (README, Abschnitt 6): Zwischenspeicher je Ansicht,
 * Aktualisieren beim Zurückkehren, gemeinsame Lade- und Fehlerzustände. Nach jeder Änderung
 * werden die betroffenen Abfragen neu geladen; bei 409 ebenfalls (frischer Stand vom Server).
 */
export const keys = {
  courses: (params: object) => ['courses', params] as const,
  course: (id: string) => ['course', id] as const,
  members: (id: string) => ['members', id] as const,
  users: (params: object) => ['users', params] as const,
  communityCode: ['communityCode'] as const,
  circles: ['circles'] as const,
  circleOverview: ['circles', 'overview'] as const,
  circleMembers: (id: string) => ['circles', 'members', id] as const,
  quiz: (courseId: string, quizId: string) => ['quiz', courseId, quizId] as const,
  submissions: (courseId: string, quizId: string) => ['quiz', courseId, quizId, 'submissions'] as const,
  agenda: ['agenda'] as const,
  notices: (target: NoticeTarget) => ['notices', 'courseId' in target ? target.courseId : target.circleId] as const,
};

export function useCourses(params: { search?: string; status?: CourseStatus; scope?: 'mine' | 'all' } = {}) {
  const api = useApi();
  return useQuery({ queryKey: keys.courses(params), queryFn: () => api.courses({ ...params, pageSize: 100 }) });
}

export function useCourse(id: string) {
  const api = useApi();
  return useQuery({ queryKey: keys.course(id), queryFn: () => api.course(id) });
}

export function useMembers(id: string, enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.members(id), queryFn: () => api.members(id), enabled });
}

function useInvalidateCourse() {
  const qc = useQueryClient();
  return (id?: string) =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['courses'] }),
      id ? qc.invalidateQueries({ queryKey: keys.course(id) }) : Promise.resolve(),
      id ? qc.invalidateQueries({ queryKey: keys.members(id) }) : Promise.resolve(),
    ]);
}

export function useCreateCourse() {
  const api = useApi();
  const invalidate = useInvalidateCourse();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CourseInput) => api.createCourse(input),
    onSuccess: (course) => {
      qc.setQueryData(keys.course(course.id), course);
      return invalidate();
    },
  });
}

/** Änderungen an einem Kurs; jede Aktion lädt Kurs und Listen neu, auch bei Fehlern. */
export function useCourseActions(course: CourseDetail | undefined) {
  const api = useApi();
  const qc = useQueryClient();
  const invalidate = useInvalidateCourse();
  const id = course?.id ?? '';
  const settle = { onSettled: () => invalidate(id) };
  const setDetail = (c: CourseDetail) => qc.setQueryData(keys.course(c.id), c);
  return {
    update: useMutation({ mutationFn: (input: CourseInput) => api.updateCourse(id, input, course!.version), onSuccess: setDetail, ...settle }),
    setStatus: useMutation({ mutationFn: (status: CourseStatus) => api.setCourseStatus(id, status, course!.version), onSuccess: setDetail, ...settle }),
    remove: useMutation({
      mutationFn: () => api.deleteCourse(id, course!.version),
      onSuccess: () => qc.removeQueries({ queryKey: keys.course(id) }),
      onSettled: () => qc.invalidateQueries({ queryKey: ['courses'] }),
    }),
    newKey: useMutation({ mutationFn: () => api.newEnrollmentKey(id), ...settle }),
    disableKey: useMutation({ mutationFn: () => api.disableEnrollmentKey(id), ...settle }),
    addSection: useMutation({ mutationFn: (input: SectionInput) => api.addSection(id, input), ...settle }),
    updateSection: useMutation({
      mutationFn: (v: { sectionId: string; input: SectionInput; version: string }) => api.updateSection(id, v.sectionId, v.input, v.version),
      ...settle,
    }),
    deleteSection: useMutation({ mutationFn: (sectionId: string) => api.deleteSection(id, sectionId), ...settle }),
    reorder: useMutation({ mutationFn: (ids: string[]) => api.reorderSections(id, ids), ...settle }),
    copy: useMutation({ mutationFn: (input: CopyCourseInput) => api.copyCourse(id, input), onSuccess: setDetail, onSettled: () => qc.invalidateQueries({ queryKey: ['courses'] }) }),
    addMaterial: useMutation({ mutationFn: (v: { sectionId: string; input: MaterialInput }) => api.addMaterial(id, v.sectionId, v.input), ...settle }),
    updateMaterial: useMutation({
      mutationFn: (v: { sectionId: string; materialId: string; input: MaterialInput; version: string }) => api.updateMaterial(id, v.sectionId, v.materialId, v.input, v.version),
      ...settle,
    }),
    deleteMaterial: useMutation({ mutationFn: (v: { sectionId: string; materialId: string }) => api.deleteMaterial(id, v.sectionId, v.materialId), ...settle }),
    reorderMaterials: useMutation({ mutationFn: (v: { sectionId: string; ids: string[] }) => api.reorderMaterials(id, v.sectionId, v.ids), ...settle }),
    upload: useMutation({ mutationFn: (v: { sectionId: string; file: UploadFile; title?: string }) => api.uploadMaterial(id, v.sectionId, v.file, v.title), ...settle }),
    setBannerColor: useMutation({ mutationFn: (color: string | null) => api.setBannerColor(id, color, course!.version), onSuccess: setDetail, ...settle }),
    uploadBanner: useMutation({ mutationFn: (file: UploadFile) => api.uploadBanner(id, file, course!.version), onSuccess: setDetail, ...settle }),
    removeBanner: useMutation({ mutationFn: () => api.removeBanner(id, course!.version), onSuccess: setDetail, ...settle }),
    addMember: useMutation({ mutationFn: (v: { username: string; role: CourseRole }) => api.addMember(id, v.username, v.role), ...settle }),
    removeMember: useMutation({ mutationFn: (userId: string) => api.removeMember(id, userId), ...settle }),
  };
}

export function useEnroll() {
  const api = useApi();
  const invalidate = useInvalidateCourse();
  return useMutation({ mutationFn: (key: string) => api.enroll(key), onSuccess: (r) => invalidate(r.courseId) });
}

export function useUsers(params: { search?: string; role?: UserRole }) {
  const api = useApi();
  // Beim Suchen die alte Liste stehen lassen, bis die neue da ist: sonst springt die Ansicht bei jedem Tastendruck.
  return useQuery({ queryKey: keys.users(params), queryFn: () => api.users({ ...params, pageSize: 100 }), placeholderData: keepPreviousData });
}

export function useUserActions() {
  const api = useApi();
  const qc = useQueryClient();
  const settle = { onSettled: () => qc.invalidateQueries({ queryKey: ['users'] }) };
  return {
    create: useMutation({ mutationFn: (input: { username: string; displayName: string; role: UserRole }) => api.createUser(input), ...settle }),
    update: useMutation({ mutationFn: (v: { id: string; role?: UserRole; disabled?: boolean }) => api.updateUser(v.id, v), ...settle }),
    resetPassword: useMutation({ mutationFn: (id: string) => api.resetPassword(id), ...settle }),
  };
}

export function useCommunityCode() {
  const api = useApi();
  return useQuery({ queryKey: keys.communityCode, queryFn: () => api.communityCode() });
}

export function useSetCommunityCode() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({ mutationFn: (code: string | null) => api.setCommunityCode(code), onSuccess: (r) => qc.setQueryData(keys.communityCode, r) });
}

export function useCircles() {
  const api = useApi();
  return useQuery({ queryKey: keys.circles, queryFn: () => api.circles(), staleTime: 60_000 });
}

export function useCircleOverview(enabled = true) {
  const api = useApi();
  return useQuery({ queryKey: keys.circleOverview, queryFn: () => api.circleOverview(), enabled });
}

export function useCircleMembers(id: string | null) {
  const api = useApi();
  return useQuery({ queryKey: keys.circleMembers(id ?? ''), queryFn: () => api.circleMembers(id!), enabled: !!id });
}

/** Kreise anlegen/ändern (Admin) und Personen zuordnen/bestätigen (Lehrkraft, Admin). */
export function useCircleActions() {
  const api = useApi();
  const qc = useQueryClient();
  const settle = {
    onSettled: () =>
      Promise.all([qc.invalidateQueries({ queryKey: ['circles'] }), qc.invalidateQueries({ queryKey: ['users'] }), qc.invalidateQueries({ queryKey: ['courses'] })]),
  };
  return {
    create: useMutation({ mutationFn: (input: { name: string; description?: string }) => api.createCircle(input), ...settle }),
    update: useMutation({ mutationFn: (v: { id: string; name: string; description?: string }) => api.updateCircle(v.id, v), ...settle }),
    remove: useMutation({ mutationFn: (id: string) => api.deleteCircle(id), ...settle }),
    assign: useMutation({ mutationFn: (v: { circleId: string; username: string }) => api.assignCircle(v.circleId, v.username), ...settle }),
    confirm: useMutation({ mutationFn: (v: { circleId: string; userId: string }) => api.confirmCircleMember(v.circleId, v.userId), ...settle }),
    removeMember: useMutation({ mutationFn: (v: { circleId: string; userId: string }) => api.removeCircleMember(v.circleId, v.userId), ...settle }),
  };
}

export function useFileLink() {
  const api = useApi();
  return useMutation({ mutationFn: (v: { courseId: string; sectionId: string; materialId: string }) => api.fileLink(v.courseId, v.sectionId, v.materialId) });
}

// ---------- Quizze ----------
export function useQuiz(courseId: string, quizId: string | undefined) {
  const api = useApi();
  return useQuery({ queryKey: keys.quiz(courseId, quizId ?? ''), queryFn: () => api.quiz(courseId, quizId!), enabled: !!quizId });
}

export function useQuizSubmissions(courseId: string, quizId: string) {
  const api = useApi();
  return useQuery({ queryKey: keys.submissions(courseId, quizId), queryFn: () => api.submissions(courseId, quizId) });
}

/** Quiz anlegen, ändern, löschen, abgeben und bewerten; lädt danach Kurs und Quiz neu. */
export function useQuizActions(courseId: string) {
  const api = useApi();
  const qc = useQueryClient();
  const invalidate = useInvalidateCourse();
  const refresh = (quizId?: string) =>
    Promise.all([
      invalidate(courseId),
      quizId ? qc.invalidateQueries({ queryKey: keys.quiz(courseId, quizId) }) : Promise.resolve(),
      quizId ? qc.invalidateQueries({ queryKey: keys.submissions(courseId, quizId) }) : Promise.resolve(),
    ]);
  const put = (q: QuizDetail) => qc.setQueryData(keys.quiz(courseId, q.id), q);
  return {
    create: useMutation({ mutationFn: (v: { sectionId: string; input: QuizInput }) => api.createQuiz(courseId, v.sectionId, v.input), onSuccess: put, onSettled: () => refresh() }),
    update: useMutation({
      mutationFn: (v: { quizId: string; input: QuizInput; version: string }) => api.updateQuiz(courseId, v.quizId, v.input, v.version),
      onSuccess: put,
      onSettled: (_d, _e, v) => refresh(v.quizId),
    }),
    uploadImage: useMutation({ mutationFn: (file: UploadFile) => api.uploadQuizImage(courseId, file) }),
    start: useMutation({ mutationFn: (quizId: string) => api.startQuiz(courseId, quizId), onSuccess: put }),
    remove: useMutation({
      mutationFn: (quizId: string) => api.deleteQuiz(courseId, quizId),
      onSuccess: (_d, quizId) => qc.removeQueries({ queryKey: keys.quiz(courseId, quizId) }),
      onSettled: () => refresh(),
    }),
    submit: useMutation({
      mutationFn: (v: { quizId: string; answers: AnswerInput[]; files?: Record<string, UploadFile> }) => api.submitQuiz(courseId, v.quizId, v.answers, v.files),
      onSuccess: put,
      onSettled: (_d, _e, v) => refresh(v.quizId),
    }),
    grade: useMutation({
      mutationFn: (v: { quizId: string; submissionId: string; grades: { questionId: string; points: number }[] }) => api.grade(courseId, v.quizId, v.submissionId, v.grades),
      onSettled: (_d, _e, v) => refresh(v.quizId),
    }),
  };
}

// ---------- Teilnehmer-Vorschläge ----------
export function useUserSuggestions(query: string) {
  const api = useApi();
  const q = query.trim();
  return useQuery({ queryKey: ['user-search', q], queryFn: () => api.searchUsers(q), enabled: q.length >= 2, placeholderData: keepPreviousData, staleTime: 30_000 });
}

// ---------- Fehlerprotokoll ----------
export function useClientErrors() {
  const api = useApi();
  return useQuery({ queryKey: ['client-errors'], queryFn: () => api.clientErrors() });
}

export function useClearClientErrors() {
  const api = useApi();
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => api.clearClientErrors(), onSettled: () => qc.invalidateQueries({ queryKey: ['client-errors'] }) });
}

// ---------- Hinweise und Fristen ----------
export type NoticeTarget = { courseId: string } | { circleId: string };

export function useAgenda() {
  const api = useApi();
  return useQuery({ queryKey: keys.agenda, queryFn: () => api.agenda() });
}

export function useNotices(target: NoticeTarget) {
  const api = useApi();
  return useQuery({ queryKey: keys.notices(target), queryFn: () => api.notices(target) });
}

/** Hinweise anlegen, ändern, löschen; lädt danach Liste und Übersicht neu. */
export function useNoticeActions(target: NoticeTarget) {
  const api = useApi();
  const qc = useQueryClient();
  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: keys.notices(target) }), qc.invalidateQueries({ queryKey: keys.agenda })]);
  return {
    create: useMutation({ mutationFn: (input: NoticeInput) => api.createNotice(target, input), onSettled: refresh }),
    update: useMutation({ mutationFn: (v: { id: string; input: NoticeInput; version: string }) => api.updateNotice(v.id, v.input, v.version), onSettled: refresh }),
    remove: useMutation({ mutationFn: (id: string) => api.deleteNotice(id), onSettled: refresh }),
  };
}
