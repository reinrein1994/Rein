export type SectionId = 'ARISTOTLE' | 'MENDEL' | 'GALILEO' | 'EINSTEIN' | 'ARCHIMEDES';

export type UserRole = 'subject_teacher' | 'adviser';

export interface AccountOption {
  id: string;
  displayName: string;
  roleLabel: string;
  role: UserRole;
  section: SectionId | 'ALL';
}

export interface AuthUser {
  id: string;
  displayName: string;
  roleLabel: string;
  role: UserRole;
  section: SectionId | 'ALL';
}

export interface ExamMeta {
  termTitle: string;
  quizName: string;
  classLabel: string;
  schoolYear: string;
  totalItems: number;
  subjectTeacher: string;
  lastUpdatedAt: string;
}

export interface ExamScoreRecord {
  code: string; // 3-digit ZipGrade ID, e.g. "600"
  section: SectionId;
  surname: string;
  givenName: string;
  middleName?: string;
  team?: string;
  score: number;
  percentage: number;
}

export interface EnrolledLearnerRecord {
  code: string;
  section: SectionId;
  team: string;
  surname: string;
  givenName: string;
  middleName: string;
}

export interface MissingLearnerInfo {
  code: string;
  section: SectionId;
  adviserName: string;
  team: string;
  surname: string;
  givenName: string;
  middleName: string;
}

export interface SectionSummary {
  section: SectionId;
  adviserName: string;
  enrolledCount: number;
  takenCount: number;
  missingCount: number;
  averagePercentage: number;
  passingCount: number; // >= 75%
}

export interface GradebookPayload {
  meta: ExamMeta;
  records: ExamScoreRecord[];
  missingLearners: MissingLearnerInfo[];
  enrolledLearners: EnrolledLearnerRecord[];
  sectionSummaries: SectionSummary[];
  allowedSections: SectionId[];
}
