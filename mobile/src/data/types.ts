/**
 * Datentypen der API (README, Abschnitt 6). Spiegeln die Records im Backend
 * (DmzMoodle.Api/Endpoints). Aufzählungen kommen als Text.
 */
export type UserRole = 'Student' | 'Teacher' | 'Admin';
export type CourseRole = 'Student' | 'Teacher';
export type CourseStatus = 'Draft' | 'Published' | 'Archived';
/** Wer einen Kurs ohne Schlüssel sieht: nur Eingeschriebene, die ganze Gemeinschaft oder bestimmte Kreise. */
export type CourseAudience = 'Enrolled' | 'Circles';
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
  banner: Banner;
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

export type Section = { id: string; title: string; summary: string; position: number; visible: boolean; version: string; materials: Material[]; quizzes: QuizSummary[] };

/** Kursbanner: Farbe aus der Palette (null = automatisch) und optional ein Bild (signierte Adresse). */
export type Banner = { color: string | null; imageUrl: string | null };

// ---------- Quizze ----------
export type QuestionKind = 'SingleChoice' | 'MultipleChoice' | 'TrueFalse' | 'Text' | 'Cloze' | 'Matching' | 'Ordering' | 'ShortAnswer' | 'FileUpload' | 'Audio';
export type SubmissionStatus = 'AwaitingReview' | 'Graded';
/** passed: nur mit Bestehensgrenze und bewertet; resultHidden: Ergebnis erst nach der Frist. */
export type SubmissionSummary = { status: SubmissionStatus; score: number; maxScore: number; submittedAt: string; passed?: boolean | null; resultHidden?: boolean };
export type QuizSummary = {
  id: string;
  title: string;
  required: boolean;
  dueAt: string | null;
  visible: boolean;
  questionCount: number;
  maxScore: number;
  mySubmission: SubmissionSummary | null;
  /** Nur für Verwaltende, sonst null. */
  submissionCount: number | null;
  awaitingReviewCount: number | null;
};
/** isCorrect nur für Verwaltende oder nach der eigenen Abgabe, sonst null. */
export type QuizOption = { id: string; text: string; isCorrect: boolean | null };
/** choices: bei Zuordnung die rechten Seiten, alphabetisch (verrät die Paare nicht). */
export type Question = {
  id: string;
  kind: QuestionKind;
  prompt: string;
  points: number;
  options: QuizOption[];
  sampleAnswer: string | null;
  choices: string[];
  /** Bild zur Frage (Bild-Frage): signierte Adresse, null = kein Bild. */
  imageId: string | null;
  imageUrl: string | null;
};
/** Hochgeladenes Bild für eine Frage; mit der Frage speichern (imageId). */
export type QuizImage = { id: string; url: string; fileName: string };
/** Datei-Abgabe und Audio-Antwort: fileUrl nur für die Person selbst und Verwaltende. */
export type Answer = { questionId: string; optionIds: string[]; text: string | null; points: number | null; fileName: string | null; fileSize: number | null; fileUrl: string | null };
export type Submission = {
  id: string;
  userId: string;
  displayName: string;
  username: string;
  status: SubmissionStatus;
  score: number;
  maxScore: number;
  submittedAt: string;
  gradedAt: string | null;
  answers: Answer[];
  /** Aktuell bestätigter Kreis der Person, zum Gruppieren der Abgaben; sonst null. */
  circleId: string | null;
  circleName: string | null;
  /** Nummer des Versuchs ab 1. */
  attempt: number;
};
export type QuizDetail = {
  id: string;
  sectionId: string;
  title: string;
  description: string;
  required: boolean;
  dueAt: string | null;
  visible: boolean;
  maxScore: number;
  questions: Question[];
  canManage: boolean;
  canSubmit: boolean;
  hasSubmissions: boolean;
  mySubmission: Submission | null;
  version: string;
} & QuizOptions & {
  attemptsUsed: number;
  /** Beginn des laufenden Versuchs (nur mit Zeitlimit). */
  startedAt: string | null;
  resultHidden: boolean;
  solutionsVisible: boolean;
  passed: boolean | null;
};
/** Abschlusstest-Optionen. */
export type QuizOptions = { timeLimitMinutes: number | null; shuffleQuestions: boolean; maxAttempts: number; passPercent: number | null; resultAfterDue: boolean };
export type QuestionInput = { kind: QuestionKind; prompt: string; points: number; options?: { text: string; correct: boolean }[]; sampleAnswer?: string | null; imageId?: string | null };
/** questions null = Fragen unverändert lassen. */
export type QuizInput = { title: string; description: string; required: boolean; dueAt: string | null; visible: boolean; questions: QuestionInput[] | null } & Partial<QuizOptions>;
export type AnswerInput = { questionId: string; optionIds?: string[]; text?: string };

export type UserSuggestion = { id: string; username: string; displayName: string; role: UserRole; circleId: string | null; circleName: string | null; circleStatus: CircleStatus };

export type ClientErrorEntry = {
  id: string;
  at: string;
  receivedAt: string;
  userId: string | null;
  userName: string;
  role: string;
  source: string;
  name: string;
  message: string;
  stack: string | null;
  componentStack: string | null;
  fatal: boolean;
  action: string | null;
  status: number | null;
  platform: string | null;
  appVersion: string | null;
};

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
  banner: Banner;
};

export type Member = { userId: string; username: string; displayName: string; role: CourseRole; joinedAt: string };

export type CourseInput = { title: string; description: string; audience?: CourseAudience; circleIds?: string[] };
export type CopyCourseInput = { title?: string; audience?: CourseAudience; circleIds?: string[] };
export type MaterialInput = { kind?: MaterialKind; title: string; body?: string; url?: string };
/** Datei zum Hochladen: im Browser ein File, in der App eine lokale Adresse (expo-document-picker). */
export type UploadFile = { name: string; size: number; mimeType?: string; uri?: string; file?: Blob };
export type FileLink = { url: string; expiresAt: string };
export type SectionInput = { title?: string; summary?: string; visible?: boolean };

// ---------- Hinweise und Fristen ----------
/** Hinweis oder Termin eines Kurses oder Kreises; verschwindet nach expiresAt (README, Abschnitt 5). */
export type Notice = {
  id: string;
  title: string;
  body: string;
  dueAt: string | null;
  expiresAt: string | null;
  courseId: string | null;
  courseTitle: string | null;
  circleId: string | null;
  circleName: string | null;
  createdBy: string;
  createdAt: string;
  version: string;
  canEdit: boolean;
  expired: boolean;
};
export type NoticeInput = { title: string; body: string; dueAt: string | null; expiresAt: string | null };
export type Deadline = { quizId: string; quizTitle: string; courseId: string; courseTitle: string; dueAt: string; required: boolean; submitted: boolean; manage: boolean };
export type Agenda = { notices: Notice[]; deadlines: Deadline[] };
