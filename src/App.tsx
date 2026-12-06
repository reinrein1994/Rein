import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  ClipboardCopy,
  Download,
  Lock,
  LogOut,
  RotateCcw,
  Save,
  Search,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import { AddLearnerModal } from './components/AddLearnerModal';
import { LoginScreen } from './components/LoginScreen';
import { MissingLearnersModal } from './components/MissingLearnersModal';
import { ScoreTable } from './components/ScoreTable';
import type {
  AccountOption,
  AuthUser,
  ExamScoreRecord,
  GradebookPayload,
  SectionId,
} from './types/gradebook';

function sortByCode(records: ExamScoreRecord[]): ExamScoreRecord[] {
  return [...records].sort((a, b) => {
    const numA = Number.parseInt(a.code, 10);
    const numB = Number.parseInt(b.code, 10);
    if (!Number.isNaN(numA) && !Number.isNaN(numB) && numA !== numB) {
      return numA - numB;
    }
    return a.code.localeCompare(b.code);
  });
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  // Prevent CSV formula injection in Excel/Google Sheets
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export default function App() {
  const [accounts, setAccounts] = useState<AccountOption[]>([]);
  const [accountsLoading, setAccountsLoading] = useState<boolean>(true);

  // Session held strictly in React memory (never persisted to localStorage/sessionStorage)
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);

  const [gradebook, setGradebook] = useState<GradebookPayload | null>(null);
  const [draftRecords, setDraftRecords] = useState<ExamScoreRecord[]>([]);
  const [draftTermTitle, setDraftTermTitle] = useState<string>('');
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [activeSection, setActiveSection] = useState<SectionId | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [copiedTable, setCopiedTable] = useState<boolean>(false);

  const [showMissingModal, setShowMissingModal] = useState<boolean>(false);
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [isEditUnlocked, setIsEditUnlocked] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    async function loadAccounts() {
      try {
        const res = await fetch('/api/auth/accounts');
        if (!res.ok) return;
        const data = (await res.json()) as { accounts: AccountOption[] };
        if (!cancelled && Array.isArray(data.accounts)) {
          setAccounts(data.accounts);
        }
      } finally {
        if (!cancelled) setAccountsLoading(false);
      }
    }
    loadAccounts();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchGradebook = useCallback(async (token: string, openModalOnArrival: boolean) => {
    setLoadingData(true);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/gradebook', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.status === 401) {
        setAuthUser(null);
        setAuthToken(null);
        setGradebook(null);
        return;
      }
      if (!res.ok) {
        throw new Error('Failed to load examination records.');
      }
      const data = (await res.json()) as GradebookPayload;
      setGradebook(data);
      setDraftRecords(sortByCode(data.records));
      setDraftTermTitle(data.meta.termTitle);
      setActiveSection(data.allowedSections.length === 1 ? data.allowedSections[0] : 'ALL');
      if (openModalOnArrival) {
        setShowMissingModal(true);
      }
    } catch {
      setStatusNotice({
        type: 'error',
        text: 'Unable to load Grade 5 MAPEH examination records.',
      });
    } finally {
      setLoadingData(false);
    }
  }, []);

  function handleLoginSuccess(user: AuthUser, token: string) {
    setAuthUser(user);
    setAuthToken(token);
    fetchGradebook(token, true);
  }

  async function handleSignOut() {
    if (authToken) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${authToken}` },
        });
      } catch {
        // Clear local memory regardless
      }
    }
    setAuthUser(null);
    setAuthToken(null);
    setGradebook(null);
    setDraftRecords([]);
    setSearchQuery('');
    setShowMissingModal(false);
    setShowAddModal(false);
    setIsEditUnlocked(false);
    setStatusNotice(null);
  }

  const isSubjectTeacher = authUser?.role === 'subject_teacher';

  const dirtyCodes = useMemo(() => {
    const dirty = new Set<string>();
    if (!gradebook) return dirty;
    const savedByCode = new Map(gradebook.records.map((r) => [r.code, r]));
    for (const draft of draftRecords) {
      const orig = savedByCode.get(draft.code);
      if (!orig || orig.score !== draft.score || orig.surname !== draft.surname || orig.givenName !== draft.givenName) {
        dirty.add(draft.code);
      }
    }
    return dirty;
  }, [draftRecords, gradebook]);

  const hasUnsavedChanges = useMemo(() => {
    if (!gradebook) return false;
    if (dirtyCodes.size > 0) return true;
    if (draftRecords.length !== gradebook.records.length) return true;
    if (draftTermTitle.trim() !== gradebook.meta.termTitle) return true;
    return false;
  }, [dirtyCodes, draftRecords.length, draftTermTitle, gradebook]);

  useEffect(() => {
    if (!hasUnsavedChanges) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUnsavedChanges]);

  function handleScoreChange(code: string, newScore: number) {
    if (!isSubjectTeacher || !isEditUnlocked || !gradebook) return;
    const totalItems = gradebook.meta.totalItems || 40;
    const percentage = Math.round((newScore / totalItems) * 1000) / 10;
    setDraftRecords((prev) =>
      prev.map((rec) =>
        rec.code === code
          ? {
              ...rec,
              score: newScore,
              percentage,
            }
          : rec,
      ),
    );
    setStatusNotice(null);
  }

  function handleAddStagedRecord(record: ExamScoreRecord) {
    if (!isSubjectTeacher || !isEditUnlocked) return;
    setDraftRecords((prev) => sortByCode([...prev, record]));
    setStatusNotice({
      type: 'success',
      text: `Staged ${record.surname}, ${record.givenName} (${record.code}). Click Save Changes to commit.`,
    });
  }

  function handleDiscardChanges() {
    if (!gradebook) return;
    setDraftRecords(sortByCode(gradebook.records));
    setDraftTermTitle(gradebook.meta.termTitle);
    setStatusNotice(null);
  }

  async function handleSaveChanges() {
    if (!isSubjectTeacher || !authToken || !gradebook) return;
    setSaving(true);
    setStatusNotice(null);
    try {
      const res = await fetch('/api/gradebook/save', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          termTitle: draftTermTitle.trim() || gradebook.meta.termTitle,
          records: draftRecords,
          addMissingToEnrolled: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setStatusNotice({ type: 'error', text: data?.error || 'Failed to save changes.' });
        return;
      }
      const updated = data as GradebookPayload;
      setGradebook(updated);
      setDraftRecords(sortByCode(updated.records));
      setDraftTermTitle(updated.meta.termTitle);
      setIsEditUnlocked(false);
      setStatusNotice({
        type: 'success',
        text: 'All examination scores and learner updates have been saved and editing has been locked.',
      });
    } catch {
      setStatusNotice({ type: 'error', text: 'Network error while saving changes.' });
    } finally {
      setSaving(false);
    }
  }

  const visibleRecords = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return sortByCode(
      draftRecords.filter((rec) => {
        if (activeSection !== 'ALL' && rec.section !== activeSection) {
          return false;
        }
        if (!query) return true;
        const fullName = `${rec.surname} ${rec.givenName} ${rec.surname}, ${rec.givenName}`.toLowerCase();
        return rec.code.includes(query) || fullName.includes(query) || rec.section.toLowerCase().includes(query);
      }),
    );
  }, [activeSection, draftRecords, searchQuery]);

  const currentStats = useMemo(() => {
    if (!gradebook) {
      return { enrolled: 0, taken: 0, missing: 0, averagePct: 0 };
    }
    const targetSummaries =
      activeSection === 'ALL'
        ? gradebook.sectionSummaries
        : gradebook.sectionSummaries.filter((s) => s.section === activeSection);
    const enrolled = targetSummaries.reduce((sum, s) => sum + s.enrolledCount, 0);

    const sectionScopedDraft =
      activeSection === 'ALL' ? draftRecords : draftRecords.filter((r) => r.section === activeSection);
    const taken = sectionScopedDraft.length;
    const missing =
      activeSection === 'ALL'
        ? gradebook.missingLearners.length
        : gradebook.missingLearners.filter((m) => m.section === activeSection).length;
    const averagePct =
      taken > 0
        ? Math.round((sectionScopedDraft.reduce((sum, r) => sum + r.percentage, 0) / taken) * 10) / 10
        : 0;

    return { enrolled, taken, missing, averagePct };
  }, [activeSection, draftRecords, gradebook]);

  async function handleCopyScores() {
    if (!gradebook) return;
    const totalItems = gradebook.meta.totalItems || 40;
    const header = `Code\tSection\tSurname\tGiven Name\tScore (${totalItems})\tPercentage`;
    const rows = visibleRecords.map(
      (r) => `${r.code}\t5-${r.section}\t${r.surname}\t${r.givenName}\t${r.score}\t${r.percentage}%`,
    );
    try {
      await navigator.clipboard.writeText([header, ...rows].join('\n'));
      setCopiedTable(true);
      setTimeout(() => setCopiedTable(false), 2200);
    } catch {
      setStatusNotice({
        type: 'error',
        text: 'Clipboard copy was blocked by the browser. Use Download CSV instead.',
      });
    }
  }

  function handleDownloadCsv() {
    if (!gradebook) return;
    const totalItems = gradebook.meta.totalItems || 40;
    const headers = ['3-Digit Code', 'Section', 'Surname', 'Given Name', `Score (/${totalItems})`, 'Percentage (%)'];
    const lines = [
      headers.map(escapeCsvCell).join(','),
      ...visibleRecords.map((r) =>
        [r.code, `5-${r.section}`, r.surname, r.givenName, r.score, `${r.percentage}%`]
          .map(escapeCsvCell)
          .join(','),
      ),
    ];
    const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    const scopeName = activeSection === 'ALL' ? 'ALL_SECTIONS' : activeSection;
    anchor.href = url;
    anchor.download = `MAPEH5_${gradebook.meta.termTitle.replace(/\s+/g, '_')}_${scopeName}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }

  if (!authUser || !authToken) {
    return (
      <LoginScreen
        accounts={accounts}
        accountsLoading={accountsLoading}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  const totalItems = gradebook?.meta.totalItems ?? 40;
  const existingCodes = new Set(draftRecords.map((r) => r.code));

  return (
    <div className="min-h-screen bg-white-isometric text-slate-900">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-xl border-b border-emerald-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-8">
          <span className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            MAPEH 5 Portal
          </span>

          <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-slate-600">
            <a
              href="#score-ledger"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Score Ledger
            </a>
            <button
              type="button"
              onClick={() => setShowMissingModal(true)}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pending Learners
            </button>
            <a
              href="#section-summary"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Section Summary
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleSignOut}
              className="btn-3d-white px-4 py-2 text-xs whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-8">
        {/* Term Header & User Scope */}
        <section className="glass-3d-panel rounded-2xl p-6 sm:p-8">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div>
              <p className="text-xs font-bold text-slate-500">
                {gradebook?.meta.classLabel ?? 'MAPEH 5 NCCS 2026-2027'} · {totalItems} Exam Items · Sorted by 3-Digit Code
              </p>

              {isSubjectTeacher && isEditUnlocked ? (
                <div className="mt-1.5 flex flex-wrap items-center gap-3">
                  <input
                    type="text"
                    aria-label="Examination Term Title"
                    value={draftTermTitle}
                    onChange={(e) => setDraftTermTitle(e.target.value)}
                    className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight bg-white/85 border border-emerald-300 rounded-xl px-3 py-1 focus:outline-none focus:border-emerald-700"
                  />
                  <span className="text-xs font-bold text-slate-500">
                    (Editable Term Label)
                  </span>
                </div>
              ) : (
                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1 text-balance">
                  {draftTermTitle || gradebook?.meta.termTitle || 'Term 2 Examination'}
                </h1>
              )}

              <p className="text-sm text-slate-600 mt-2">
                Signed in as <span className="font-extrabold text-slate-900">{authUser.displayName}</span> ·{' '}
                {authUser.roleLabel} ·{' '}
                <span className="font-bold text-slate-800">
                  {isSubjectTeacher
                    ? isEditUnlocked
                      ? 'Editing Unlocked (Remember to Save & Lock)'
                      : 'Editing Locked (Protected Against Accidental Changes)'
                    : 'Read-Only Copy & Export'}
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setShowMissingModal(true)}
                className="btn-3d-white px-4 py-2.5 text-xs whitespace-nowrap"
              >
                <AlertCircle className="w-4 h-4 text-amber-600" />
                <span>
                  Exam Comparison ({gradebook?.missingLearners.length ?? 0} Pending)
                </span>
              </button>

              <button
                type="button"
                onClick={handleCopyScores}
                disabled={visibleRecords.length === 0}
                className="btn-3d-white px-4 py-2.5 text-xs whitespace-nowrap"
              >
                {copiedTable ? (
                  <Check className="w-4 h-4 text-emerald-600" />
                ) : (
                  <ClipboardCopy className="w-4 h-4" />
                )}
                <span>{copiedTable ? 'Copied for Excel / Sheets' : 'Copy Scores'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={visibleRecords.length === 0}
                className="btn-3d-white px-4 py-2.5 text-xs whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>Download CSV</span>
              </button>
            </div>
          </div>
        </section>

        {/* 4-Column KPI Summary Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="glass-3d-panel rounded-2xl p-5">
            <p className="text-xs font-bold text-slate-500">Enrolled Learners</p>
            <p className="text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
              {currentStats.enrolled}
            </p>
            <p className="text-xs text-slate-500 mt-1">Official class roster</p>
          </div>

          <div className="glass-3d-panel rounded-2xl p-5">
            <p className="text-xs font-bold text-slate-500">Exam Takers Recorded</p>
            <p className="text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
              {currentStats.taken}
            </p>
            <p className="text-xs text-slate-500 mt-1">Scores on file</p>
          </div>

          <div className="glass-3d-panel rounded-2xl p-5">
            <p className="text-xs font-bold text-slate-500">Not Yet Taking Exam</p>
            <p
              className={`text-3xl font-extrabold tabular-nums mt-1 ${
                currentStats.missing > 0 ? 'text-amber-700' : 'text-emerald-700'
              }`}
            >
              {currentStats.missing}
            </p>
            <button
              type="button"
              onClick={() => setShowMissingModal(true)}
              className="text-xs font-bold text-slate-700 underline underline-offset-2 hover:text-slate-900 mt-1"
            >
              View comparison list
            </button>
          </div>

          <div className="glass-3d-panel rounded-2xl p-5">
            <p className="text-xs font-bold text-slate-500">Average Percentage</p>
            <p className="text-3xl font-extrabold text-slate-900 tabular-nums mt-1">
              {currentStats.averagePct.toFixed(1)}%
            </p>
            <p className="text-xs text-slate-500 mt-1">Out of {totalItems} items</p>
          </div>
        </section>

        {/* Status Feedback */}
        {statusNotice && (
          <div
            role="status"
            className={`glass-3d-panel rounded-xl px-5 py-3.5 text-sm font-bold flex items-center justify-between gap-4 ${
              statusNotice.type === 'error' ? 'text-red-700 border-red-300' : 'text-emerald-800 border-emerald-300'
            }`}
          >
            <span>{statusNotice.text}</span>
            <button
              type="button"
              onClick={() => setStatusNotice(null)}
              className="text-xs font-extrabold underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Subject Teacher Staged Save Bar */}
        {isSubjectTeacher && hasUnsavedChanges && (
          <div className="glass-3d-panel rounded-2xl px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-amber-300">
            <div>
              <p className="text-sm font-extrabold text-slate-900">
                Unsaved Examination Changes Staged
              </p>
              <p className="text-xs text-slate-600">
                Review modified scores or newly added learners below before saving to the portal.
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleDiscardChanges}
                disabled={saving}
                className="btn-3d-white px-4 py-2.5 text-xs whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Discard</span>
              </button>
              <button
                type="button"
                onClick={handleSaveChanges}
                disabled={saving}
                className="btn-3d-primary px-5 py-2.5 text-xs whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Controls: Section Tabs + Search + Subject Teacher Add/Save */}
        <section id="score-ledger" className="space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            {/* Section Segmented Controls */}
            {gradebook && gradebook.allowedSections.length > 1 ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveSection('ALL')}
                  className={`px-4 py-2 text-xs font-extrabold whitespace-nowrap ${
                    activeSection === 'ALL' ? 'tab-3d-active' : 'tab-3d'
                  }`}
                >
                  All Sections ({draftRecords.length})
                </button>
                {gradebook.allowedSections.map((sec) => {
                  const count = draftRecords.filter((r) => r.section === sec).length;
                  return (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setActiveSection(sec)}
                      className={`px-4 py-2 text-xs font-extrabold whitespace-nowrap ${
                        activeSection === sec ? 'tab-3d-active' : 'tab-3d'
                      }`}
                    >
                      5-{sec} ({count})
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="flex items-center gap-2 text-sm font-extrabold text-slate-900">
                <Users className="w-4 h-4 text-slate-600" />
                <span>Section 5-{activeSection} Official Score Sheet</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search learner or 3-digit code..."
                  className="w-full pl-10 pr-4 py-2.5 bg-white/95 border border-emerald-300 rounded-xl text-xs font-bold text-slate-900 placeholder:text-slate-400 shadow-[0_3px_0_0_#86efac] focus:outline-none focus:border-emerald-700"
                />
              </div>

              {isSubjectTeacher && (
                <>
                  <button
                    type="button"
                    onClick={() => setIsEditUnlocked((prev) => !prev)}
                    className={`${isEditUnlocked ? 'btn-3d-primary' : 'btn-3d-white'} px-4 py-2.5 text-xs whitespace-nowrap`}
                  >
                    {isEditUnlocked ? (
                      <>
                        <Lock className="w-4 h-4" />
                        <span>Lock Editing</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-4 h-4" />
                        <span>Unlock Editing</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    disabled={!isEditUnlocked}
                    title={isEditUnlocked ? 'Add a learner and exam score' : 'Unlock editing first to add learners'}
                    className="btn-3d-white px-4 py-2.5 text-xs whitespace-nowrap"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>Add Learner & Score</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveChanges}
                    disabled={!hasUnsavedChanges || saving}
                    className="btn-3d-primary px-5 py-2.5 text-xs whitespace-nowrap"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {loadingData ? (
            <div className="glass-3d-panel rounded-2xl p-10 text-center text-sm font-bold text-slate-500">
              Loading Term 2 examination records...
            </div>
          ) : (
            <ScoreTable
              records={visibleRecords}
              totalItems={totalItems}
              canEdit={Boolean(isSubjectTeacher && isEditUnlocked)}
              showSectionColumn={activeSection === 'ALL'}
              dirtyCodes={dirtyCodes}
              onScoreChange={handleScoreChange}
            />
          )}
        </section>

        {/* Section Summary Breakdown */}
        {gradebook && (
          <section id="section-summary" className="space-y-4 pb-8">
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                Section Performance & Completion Summary
              </h2>
              <p className="text-xs text-slate-500 font-semibold">
                Comparison between enrolled roster and recorded {gradebook.meta.termTitle} scores
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {gradebook.sectionSummaries.map((summary) => (
                <div key={summary.section} className="glass-3d-panel rounded-2xl p-5 space-y-3">
                  <div className="flex items-baseline justify-between">
                    <h3 className="text-base font-extrabold text-slate-900">
                      5-{summary.section}
                    </h3>
                    <span className="text-xs font-bold text-slate-500">
                      Adviser: {summary.adviserName}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/80 text-xs">
                    <div>
                      <p className="text-slate-500 font-semibold">Completed</p>
                      <p className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {summary.takenCount}/{summary.enrolledCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 font-semibold">Pending</p>
                      <p
                        className={`text-sm font-extrabold tabular-nums mt-0.5 ${
                          summary.missingCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {summary.missingCount}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500 font-semibold">Section Avg</p>
                      <p className="text-sm font-extrabold text-slate-900 tabular-nums mt-0.5">
                        {summary.averagePercentage.toFixed(1)}%
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>

      {gradebook && (
        <MissingLearnersModal
          isOpen={showMissingModal}
          onClose={() => setShowMissingModal(false)}
          termTitle={gradebook.meta.termTitle}
          missingLearners={gradebook.missingLearners}
          sectionSummaries={gradebook.sectionSummaries}
          isSubjectTeacher={Boolean(isSubjectTeacher)}
        />
      )}

      {isSubjectTeacher && gradebook && (
        <AddLearnerModal
          isOpen={showAddModal}
          onClose={() => setShowAddModal(false)}
          totalItems={totalItems}
          existingCodes={existingCodes}
          missingLearners={gradebook.missingLearners}
          onAddRecord={handleAddStagedRecord}
        />
      )}
    </div>
  );
}
