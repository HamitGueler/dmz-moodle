/**
 * Datentypen der API (README, Abschnitt 6). Spiegeln die Records im Backend
 * (DmzMoodle.Api/Endpoints). Aufzählungen kommen als Text.
 */
export type UserRole = 'Student' | 'Teacher' | 'Admin';
export type CourseRole = 'Student' | 'Teacher';
export type CourseStatus = 'Draft' | 'Published' | 'Archived';
/** Wer einen Kurs ohne Schlüssel sieht: nur Eingeschriebene, die ganze Gemeinschaft oder bestimmte Kreise. */
export type CourseAudience = 'Enrolled' | 'Community' | 'Circles';
export type CircleStatus = 'None' | 'Pending' | 'Confirmed';
export type MaterialKind = 'Text' | 'Link' | 'File';

export type User = {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  disabled: boolean;
  mustChangePassword: boolean;
  createdAt: string;
  circleId: string | null;
  circleStatus: CircleStatus;
};

export type Circle = { id: string; name: string; description: string; position: number };
export type CircleOverview = Circle & { memberCount: number; pendingCount: number; courseCount: number };
export type CircleRef = { id: string; name: string };
export type CircleMember = { userId: string; username: string; displayName: string; role: UserRole; status: CircleStatus };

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
  audience: CourseAudience;
  circles: CircleRef[];
};

export type Material = {
  id: string;
  kind: MaterialKind;
  title: string;
  /** Markdown, nur bei Text. */
  body: string | null;
  /** Nur bei Link. */
  url: string | null;
  fileName: string | null;
  contentType: string | null;
  size: number | null;
  position: number;
  updatedAt: string;
  version: string;
};

export type Section = { id: string; title: string; summary: string; position: number; visible: boolean; version: string; materials: Material[] };

export type CourseDetail = {
  id: string;
  title: string;
  description: string;
  status: CourseStatus;
  myRole: CourseRole | null;
  teachers: string[];
  studentCount: number;
  enrollmentKey: string | null;
  permissions: { canManage: boolean; canEditContent: boolean; canDelete: boolean; canCopy: boolean };
  sections: Section[];
  createdAt: string;
  updatedAt: string;
  version: string;
  audience: CourseAudience;
  circles: CircleRef[];
};

export type Member = { userId: string; username: string; displayName: string; role: CourseRole; joinedAt: string };

export type CourseInput = { title: string; description: string; audience?: CourseAudience; circleIds?: string[] };
export type CopyCourseInput = { title?: string; audience?: CourseAudience; circleIds?: string[] };
export type MaterialInput = { kind?: MaterialKind; title: string; body?: string; url?: string };
/** Datei zum Hochladen: im Browser ein File, in der App eine lokale Adresse (expo-document-picker). */
export type UploadFile = { name: string; size: number; mimeType?: string; uri?: string; file?: Blob };
export type FileLink = { url: string; expiresAt: string };
export type SectionInput = { title?: string; summary?: string; visible?: boolean };
