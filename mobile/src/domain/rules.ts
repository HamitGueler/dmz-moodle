import type { CourseRole, CourseStatus, UserRole } from '../data/types';

/**
 * Kursregeln, gespiegelt aus dem Backend (DmzMoodle.Domain/CourseAccess.cs). Maßgeblich ist
 * immer der Server: Die App nutzt die Rechte, die er je Kurs mitliefert (permissions).
 * Diese Kopie dient nur dem Vorschau-Server und wird gegen dieselben Fälle getestet.
 */
export const canCreateCourse = (role: UserRole) => role === 'Teacher' || role === 'Admin';

export const canView = (role: UserRole, membership: CourseRole | null, status: CourseStatus) =>
  role === 'Admin' || membership === 'Teacher' || (membership === 'Student' && status !== 'Draft');

export const canManage = (role: UserRole, membership: CourseRole | null) =>
  role === 'Admin' || (membership === 'Teacher' && role !== 'Student');

export const canEditContent = (role: UserRole, membership: CourseRole | null, status: CourseStatus) =>
  canManage(role, membership) && status !== 'Archived';

export const canDelete = (role: UserRole, membership: CourseRole | null, status: CourseStatus) =>
  canManage(role, membership) && status !== 'Published';

export const canSelfEnroll = (status: CourseStatus) => status === 'Published';

const transitions: Record<CourseStatus, CourseStatus[]> = {
  Draft: ['Published', 'Archived'],
  Published: ['Draft', 'Archived'],
  Archived: ['Draft'],
};

export const isAllowedTransition = (from: CourseStatus, to: CourseStatus) => transitions[from].includes(to);
