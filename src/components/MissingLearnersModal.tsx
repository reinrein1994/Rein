import { useState } from 'react';
import { AlertTriangle, Check, CheckCircle2, Copy, X } from 'lucide-react';
import type { MissingLearnerInfo, SectionSummary } from '../types/gradebook';

interface MissingLearnersModalProps {
  isOpen: boolean;
  onClose: () => void;
  termTitle: string;
  missingLearners: MissingLearnerInfo[];
  sectionSummaries: SectionSummary[];
  isSubjectTeacher: boolean;
}

export function MissingLearnersModal({
  isOpen,
  onClose,
  termTitle,
  missingLearners,
  sectionSummaries,
  isSubjectTeacher,
}: MissingLearnersModalProps) {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const totalEnrolled = sectionSummaries.reduce((acc, s) => acc + s.enrolledCount, 0);
  const totalTaken = sectionSummaries.reduce((acc, s) => acc + s.takenCount, 0);
  const hasMissing = missingLearners.length > 0;

  async function handleCopyMissing() {
    const header = `Code\tSection\tAdviser\tTeam\tLearner Name`;
    const rows = missingLearners.map((m) => {
      const middle = m.middleName && m.middleName !== '-' ? ` ${m.middleName}` : '';
      return `${m.code}\t5-${m.section}\t${m.adviserName}\t${m.team}\t${m.surname}, ${m.givenName}${middle}`;
    });
    try {
      await navigator.clipboard.writeText([header, ...rows].join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/20 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="missing-learners-title"
    >
      <div className="glass-3d-modal w-full max-w-3xl rounded-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Modal Header */}
        <div className="px-6 py-5 border-b border-emerald-200 flex items-start justify-between gap-4 bg-emerald-50/70">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 border border-emerald-400 shadow-[0_4px_0_0_#4ade80] flex items-center justify-center shrink-0">
              {hasMissing ? (
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              ) : (
                <CheckCircle2 className="w-5 h-5 text-emerald-700" />
              )}
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500">
                Enrollment vs. {termTitle} Comparison
              </p>
              <h2
                id="missing-learners-title"
                className="text-xl font-extrabold text-slate-900 tracking-tight mt-0.5"
              >
                {hasMissing
                  ? `${missingLearners.length} Learner${missingLearners.length === 1 ? '' : 's'} Not Yet Taking the Exam`
                  : 'All Enrolled Learners Completed the Exam'}
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                {totalTaken} of {totalEnrolled} enrolled learners have recorded scores in {termTitle}.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close comparison dialog"
            className="btn-3d-white p-2 text-slate-700"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto space-y-5 bg-white/50">
          {/* Section Coverage Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {sectionSummaries.map((summary) => (
              <div
                key={summary.section}
                className="bg-emerald-50/70 border border-emerald-300 rounded-xl p-3.5 shadow-[0_3px_0_0_#86efac]"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-slate-900">
                    5-{summary.section}
                  </span>
                  <span className="text-xs font-bold text-slate-500 tabular-nums">
                    {summary.takenCount}/{summary.enrolledCount}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1">
                  Adviser: {summary.adviserName} ·{' '}
                  <span
                    className={
                      summary.missingCount > 0 ? 'text-amber-700 font-bold' : 'text-emerald-700 font-bold'
                    }
                  >
                    {summary.missingCount > 0 ? `${summary.missingCount} pending` : 'Complete'}
                  </span>
                </p>
              </div>
            ))}
          </div>

          {hasMissing ? (
            <div className="bg-white border border-emerald-300 rounded-xl overflow-hidden shadow-[0_4px_0_0_#86efac]">
              <div className="px-4 py-3 border-b border-emerald-200 bg-emerald-50/80 flex items-center justify-between">
                <h3 className="text-sm font-extrabold text-slate-900">
                  Pending Learners Without Exam Score
                </h3>
                <span className="text-xs font-semibold text-slate-500">
                  Ordered by 3-digit code
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-bold text-slate-500 bg-white">
                      <th className="py-2.5 px-4 w-20">Code</th>
                      <th className="py-2.5 px-4">Learner Name</th>
                      {isSubjectTeacher && <th className="py-2.5 px-4">Section & Adviser</th>}
                      <th className="py-2.5 px-4">Group</th>
                      <th className="py-2.5 px-4">Exam Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {missingLearners.map((learner) => {
                      const middle =
                        learner.middleName && learner.middleName !== '-' ? ` ${learner.middleName}` : '';
                      return (
                        <tr key={learner.code} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-mono-code text-xs text-slate-400">
                            {learner.code}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-900">
                            {learner.surname}, {learner.givenName}
                            {middle}
                          </td>
                          {isSubjectTeacher && (
                            <td className="py-3 px-4 text-slate-600 text-xs font-semibold">
                              5-{learner.section} · {learner.adviserName}
                            </td>
                          )}
                          <td className="py-3 px-4 text-slate-600 text-xs font-semibold">
                            {learner.team}
                          </td>
                          <td className="py-3 px-4 text-xs font-bold text-amber-700">
                            Not Yet Taken
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="bg-emerald-50/70 border border-emerald-300 rounded-xl p-6 text-center shadow-[0_4px_0_0_#86efac]">
              <p className="text-base font-extrabold text-slate-900">
                100% Participation Achieved
              </p>
              <p className="text-sm text-slate-600 mt-1">
                Every enrolled learner in your view has a recorded Term 2 MAPEH examination score.
              </p>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-emerald-200 bg-emerald-50/60 flex flex-wrap items-center justify-between gap-3">
          <div>
            {hasMissing && (
              <button
                type="button"
                onClick={handleCopyMissing}
                className="btn-3d-white px-4 py-2.5 text-xs whitespace-nowrap"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied Missing List' : 'Copy Missing List'}</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-3d-primary px-6 py-2.5 text-sm whitespace-nowrap"
          >
            Acknowledge & View Scores
          </button>
        </div>
      </div>
    </div>
  );
}
