import fs from 'node:fs';
import path from 'node:path';
import type {
  AuthUser,
  EnrolledLearnerRecord,
  ExamMeta,
  ExamScoreRecord,
  GradebookPayload,
  MissingLearnerInfo,
  SectionId,
  SectionSummary,
} from '../src/types/gradebook.ts';
import { INITIAL_ENROLLED_LEARNERS, INITIAL_EXAM_META, INITIAL_EXAM_RECORDS, SECTION_ADVISERS } from './seedData.ts';

interface StoredGradebook {
  meta: ExamMeta;
  records: ExamScoreRecord[];
  enrolledLearners: EnrolledLearnerRecord[];
}

const ALL_SECTIONS: SectionId[] = ['ARISTOTLE', 'MENDEL', 'GALILEO', 'EINSTEIN', 'ARCHIMEDES'];
const VALID_SECTION_SET = new Set<SectionId>(ALL_SECTIONS);

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'gradebook-store.json');

function assertConfinedPath(targetPath: string): void {
  if (!targetPath.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid storage path configuration.');
  }
}

function sanitizeText(value: unknown, maxLen = 80): string {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

function sortByThreeDigitCode<T extends { code: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const numA = Number.parseInt(a.code, 10);
    const numB = Number.parseInt(b.code, 10);
    if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
      return numA - numB;
    }
    return a.code.localeCompare(b.code);
  });
}

function computePercentage(score: number, totalItems: number): number {
  if (totalItems <= 0) return 0;
  return Math.round((score / totalItems) * 1000) / 10;
}

function ensureStoreInitialized(): StoredGradebook {
  assertConfinedPath(STORE_PATH);
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: StoredGradebook = {
      meta: INITIAL_EXAM_META,
      records: sortByThreeDigitCode(INITIAL_EXAM_RECORDS),
      enrolledLearners: sortByThreeDigitCode(INITIAL_ENROLLED_LEARNERS),
    };
    writeStoreAtomically(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as StoredGradebook;
    if (!parsed || !Array.isArray(parsed.records) || !Array.isArray(parsed.enrolledLearners)) {
      throw new Error('Corrupted gradebook store format.');
    }
    return {
      meta: parsed.meta ?? INITIAL_EXAM_META,
      records: sortByThreeDigitCode(parsed.records),
      enrolledLearners: sortByThreeDigitCode(parsed.enrolledLearners),
    };
  } catch {
    const fallback: StoredGradebook = {
      meta: INITIAL_EXAM_META,
      records: sortByThreeDigitCode(INITIAL_EXAM_RECORDS),
      enrolledLearners: sortByThreeDigitCode(INITIAL_ENROLLED_LEARNERS),
    };
    writeStoreAtomically(fallback);
    return fallback;
  }
}

function writeStoreAtomically(data: StoredGradebook): void {
  assertConfinedPath(STORE_PATH);
  const tempPath = path.resolve(DATA_DIR, `gradebook-store.${process.pid}.${Date.now()}.tmp`);
  assertConfinedPath(tempPath);
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tempPath, STORE_PATH);
}

function computeMissingLearners(
  enrolledLearners: EnrolledLearnerRecord[],
  records: ExamScoreRecord[],
): MissingLearnerInfo[] {
  const takenCodes = new Set(records.map((r) => r.code));
  const takenNames = new Set(
    records.map((r) => `${r.section}::${r.surname.toUpperCase()}::${r.givenName.toUpperCase()}`),
  );

  const missing: MissingLearnerInfo[] = [];
  for (const learner of enrolledLearners) {
    const nameKey = `${learner.section}::${learner.surname.toUpperCase()}::${learner.givenName.toUpperCase()}`;
    if (!takenCodes.has(learner.code) && !takenNames.has(nameKey)) {
      missing.push({
        code: learner.code,
        section: learner.section,
        adviserName: SECTION_ADVISERS[learner.section],
        team: learner.team,
        surname: learner.surname,
        givenName: learner.givenName,
        middleName: learner.middleName,
      });
    }
  }
  return sortByThreeDigitCode(missing);
}

export function getGradebookForUser(user: AuthUser): GradebookPayload {
  const store = ensureStoreInitialized();
  const allowedSections: SectionId[] =
    user.role === 'subject_teacher' || user.section === 'ALL' ? ALL_SECTIONS : [user.section];
  const allowedSet = new Set<SectionId>(allowedSections);

  const scopedRecords = sortByThreeDigitCode(
    store.records.filter((r) => allowedSet.has(r.section)),
  );
  const scopedEnrolled = sortByThreeDigitCode(
    store.enrolledLearners.filter((e) => allowedSet.has(e.section)),
  );
  const scopedMissing = computeMissingLearners(scopedEnrolled, scopedRecords);

  const sectionSummaries: SectionSummary[] = allowedSections.map((section) => {
    const secRecords = scopedRecords.filter((r) => r.section === section);
    const secEnrolled = scopedEnrolled.filter((e) => e.section === section);
    const secMissing = scopedMissing.filter((m) => m.section === section);
    const avg =
      secRecords.length > 0
        ? Math.round((secRecords.reduce((sum, r) => sum + r.percentage, 0) / secRecords.length) * 10) / 10
        : 0;
    const passingCount = secRecords.filter((r) => r.percentage >= 75).length;
    return {
      section,
      adviserName: SECTION_ADVISERS[section],
      enrolledCount: secEnrolled.length,
      takenCount: secRecords.length,
      missingCount: secMissing.length,
      averagePercentage: avg,
      passingCount,
    };
  });

  return {
    meta: store.meta,
    records: scopedRecords,
    missingLearners: scopedMissing,
    enrolledLearners: scopedEnrolled,
    sectionSummaries,
    allowedSections,
  };
}

export interface SaveGradebookInput {
  termTitle?: string;
  records: Array<{
    code: string;
    section: SectionId;
    surname: string;
    givenName: string;
    middleName?: string;
    team?: string;
    score: number;
  }>;
  addMissingToEnrolled?: boolean;
}

export function saveGradebookChanges(input: SaveGradebookInput): { ok: true; payload: GradebookPayload } | { ok: false; error: string } {
  const store = ensureStoreInitialized();
  const totalItems = store.meta.totalItems || 40;

  if (!input || !Array.isArray(input.records)) {
    return { ok: false, error: 'Invalid payload: records array is required.' };
  }
  if (input.records.length > 500) {
    return { ok: false, error: 'Record count exceeds safe limit.' };
  }

  const seenCodes = new Set<string>();
  const enrolledMap = new Map(store.enrolledLearners.map((e) => [e.code, e]));
  const updatedEnrolled = [...store.enrolledLearners];
  const validatedRecords: ExamScoreRecord[] = [];

  for (const item of input.records) {
    if (!item || typeof item !== 'object') {
      return { ok: false, error: 'Invalid learner entry.' };
    }
    const code = sanitizeText(item.code, 10);
    if (!/^\d{3}$/.test(code)) {
      return { ok: false, error: `Invalid 3-digit code "${code}". Every learner must have a 3-digit numeric code (e.g., 600).` };
    }
    if (seenCodes.has(code)) {
      return { ok: false, error: `Duplicate 3-digit code "${code}" detected.` };
    }
    seenCodes.add(code);

    if (!VALID_SECTION_SET.has(item.section)) {
      return { ok: false, error: `Invalid section for learner ${code}.` };
    }

    const surname = sanitizeText(item.surname, 80).toUpperCase();
    const givenName = sanitizeText(item.givenName, 80).toUpperCase();
    if (!surname || !givenName) {
      return { ok: false, error: `Learner ${code} must have both a surname and given name.` };
    }

    const numericScore = Number(item.score);
    if (!Number.isFinite(numericScore) || numericScore < 0 || numericScore > totalItems) {
      return { ok: false, error: `Score for ${surname}, ${givenName} (${code}) must be between 0 and ${totalItems}.` };
    }
    const cleanScore = Math.round(numericScore * 10) / 10;

    const existingEnrolled = enrolledMap.get(code);
    const middleName = sanitizeText(item.middleName ?? existingEnrolled?.middleName ?? '-', 60).toUpperCase() || '-';
    const team = sanitizeText(item.team ?? existingEnrolled?.team ?? 'Team A', 20) || 'Team A';

    if (!existingEnrolled && input.addMissingToEnrolled !== false) {
      const newEnrolled: EnrolledLearnerRecord = {
        code,
        section: item.section,
        team,
        surname,
        givenName,
        middleName,
      };
      enrolledMap.set(code, newEnrolled);
      updatedEnrolled.push(newEnrolled);
    }

    validatedRecords.push({
      code,
      section: item.section,
      surname,
      givenName,
      middleName,
      team,
      score: cleanScore,
      percentage: computePercentage(cleanScore, totalItems),
    });
  }

  const nextTermTitle = sanitizeText(input.termTitle, 80);
  const nextMeta: ExamMeta = {
    ...store.meta,
    termTitle: nextTermTitle || store.meta.termTitle,
    lastUpdatedAt: new Date().toISOString(),
  };

  const nextStore: StoredGradebook = {
    meta: nextMeta,
    records: sortByThreeDigitCode(validatedRecords),
    enrolledLearners: sortByThreeDigitCode(updatedEnrolled),
  };

  writeStoreAtomically(nextStore);

  const adminUser: AuthUser = {
    id: 'subject-teacher',
    displayName: 'Mr. Vega',
    roleLabel: 'MAPEH 5 Subject Teacher (Full Access)',
    role: 'subject_teacher',
    section: 'ALL',
  };

  return { ok: true, payload: getGradebookForUser(adminUser) };
}
