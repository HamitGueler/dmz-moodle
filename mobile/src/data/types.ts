/**
 * Datentypen der API (README, Abschnitt 6). Spiegeln die Records im Backend
 * (DmzMoodle.Api/Endpoints). Aufzählungen kommen als Text.
 */
export type UserRole = 'Student' | 'Teacher' | 'Admin';
export type CourseRole = 'Student' | 'Teacher';
export type CourseStatus = 'Draft' | 'Published' | 'Archived';

export type User = {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  disabled: boolean;
  mustChangePassword: boolean;
  createdAt: string;
};

export type Token = { token: string; expiresAt: string; user: User };

export type Paged<T> = { items: T[]; total: number; page: number; pageSize: number };

export type CourseSummary = {
  id: string;
  title: string;
  description: string;
  status: CourseStatus;
  myRole: CourseRole | null;
  teachers: string[];
  studentCount: number;
  sectionCount: number;
  updatedAt: string;
};

export type Section = { id: string; title: string; summary: string; position: number; visible: boolean; version: string };

export type CourseDetail = {
  id: string;
  title: string;
  description: string;
  status: CourseStatus;
  myRole: CourseRole | null;
  teachers: string[];
  studentCount: number;
  enrollmentKey: string | null;
  permissions: { canManage: boolean; canEditContent: boolean; canDelete: boolean };
  sections: Section[];
  createdAt: string;
  updatedAt: string;
  version: string;
};

export type Member = { userId: string; username: string; displayName: string; role: CourseRole; joinedAt: string };

export type CourseInput = { title: string; description: string };
export type SectionInput = { title?: string; summary?: string; visible?: boolean };
