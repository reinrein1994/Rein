import { useState, type FormEvent } from 'react';
import { UserPlus, X } from 'lucide-react';
import type { ExamScoreRecord, MissingLearnerInfo, SectionId } from '../types/gradebook';

interface AddLearnerModalProps {
  isOpen: boolean;
  onClose: () => void;
  totalItems: number;
  existingCodes: Set<string>;
  missingLearners: MissingLearnerInfo[];
  onAddRecord: (record: ExamScoreRecord) => void;
}

const SECTIONS: SectionId[] = ['ARISTOTLE', 'MENDEL', 'GALILEO', 'EINSTEIN', 'ARCHIMEDES'];

function suggestNextCode(existingCodes: Set<string>): string {
  let maxCode = 773;
  for (const c of existingCodes) {
    const parsed = Number.parseInt(c, 10);
    if (!Number.isNaN(parsed) && parsed > maxCode) {
      maxCode = parsed;
    }
  }
  const next = maxCode + 1;
  return String(next).padStart(3, '0').slice(0, 3);
}

export function AddLearnerModal({
  isOpen,
  onClose,
  totalItems,
  existingCodes,
  missingLearners,
  onAddRecord,
}: AddLearnerModalProps) {
  const [code, setCode] = useState<string>(() => suggestNextCode(existingCodes));
  const [section, setSection] = useState<SectionId>('ARISTOTLE');
  const [surname, setSurname] = useState<string>('');
  const [givenName, setGivenName] = useState<string>('');
  const [middleName, setMiddleName] = useState<string>('');
  const [team, setTeam] = useState<string>('Team A');
  const [scoreInput, setScoreInput] = useState<string>('');
  const [error, setError] = useState<string>('');

  if (!isOpen) return null;

  function handleSelectMissing(learner: MissingLearnerInfo) {
    setCode(learner.code);
    setSection(learner.section);
    setSurname(learner.surname);
    setGivenName(learner.givenName);
    setMiddleName(learner.middleName === '-' ? '' : learner.middleName);
    setTeam(learner.team);
    setError('');
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const cleanCode = code.trim();
    if (!/^\d{3}$/.test(cleanCode)) {
      setError('Number code must be exactly 3 digits (e.g., 607 or 774).');
      return;
    }
    if (existingCodes.has(cleanCode)) {
      setError(`Code ${cleanCode} is already assigned in the exam score list.`);
      return;
    }
    const cleanSurname = surname.trim().toUpperCase();
    const cleanGiven = givenName.trim().toUpperCase();
    if (!cleanSurname || !cleanGiven) {
      setError('Please enter both Surname and Given Name.');
      return;
    }
    const parsedScore = Number(scoreInput);
    if (scoreInput.trim() === '' || !Number.isFinite(parsedScore) || parsedScore < 0 || parsedScore > totalItems) {
      setError(`Score must be a valid number between 0 and ${totalItems}.`);
      return;
    }

    const cleanScore = Math.round(parsedScore * 10) / 10;
    const percentage = Math.round((cleanScore / totalItems) * 1000) / 10;

    onAddRecord({
      code: cleanCode,
      section,
      surname: cleanSurname,
      givenName: cleanGiven,
      middleName: middleName.trim().toUpperCase() || '-',
      team: team.trim() || 'Team A',
      score: cleanScore,
      percentage,
    });
    onClose();
  }

  const previewScore = Number(scoreInput);
  const previewPercentage =
    scoreInput.trim() !== '' && Number.isFinite(previewScore) && previewScore >= 0 && previewScore <= totalItems
      ? Math.round((previewScore / totalItems) * 1000) / 10
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/20 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="add-learner-title"
    >
      <div className="glass-3d-modal w-full max-w-2xl rounded-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="px-6 py-5 border-b border-emerald-200 flex items-center justify-between bg-emerald-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-400 shadow-[0_3px_0_0_#4ade80] flex items-center justify-center">
              <UserPlus className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <h2 id="add-learner-title" className="text-lg font-extrabold text-slate-900">
                Add Learner & Exam Score
              </h2>
              <p className="text-xs text-slate-500 font-semibold">
                Changes stay staged until you click Save Changes.
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close modal" className="btn-3d-white p-2">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5 bg-white/60">
          {missingLearners.length > 0 && (
            <div className="bg-emerald-50/70 border border-emerald-300 rounded-xl p-4 shadow-[0_3px_0_0_#86efac]">
              <p className="text-xs font-extrabold text-slate-700 mb-2">
                Quick-Fill Enrolled Learners Without Scores ({missingLearners.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {missingLearners.map((m) => (
                  <button
                    key={m.code}
                    type="button"
                    onClick={() => handleSelectMissing(m)}
                    className="btn-3d-white px-3 py-1.5 text-xs whitespace-nowrap"
                  >
                    <span className="font-mono-code text-slate-400">{m.code}</span>
                    <span>
                      {m.surname}, {m.givenName} (5-{m.section})
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="new-code" className="block text-xs font-bold text-slate-700 mb-1.5">
                3-Digit Number Code
              </label>
              <input
                id="new-code"
                type="text"
                maxLength={3}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, '').slice(0, 3));
                  setError('');
                }}
                placeholder="e.g. 607"
                className="w-full px-3.5 py-2.5 bg-white border border-emerald-300 rounded-xl text-sm font-mono-code text-slate-900 focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="new-section" className="block text-xs font-bold text-slate-700 mb-1.5">
                Section
              </label>
              <select
                id="new-section"
                value={section}
                onChange={(e) => setSection(e.target.value as SectionId)}
                className="w-full px-3.5 py-2.5 bg-white border border-emerald-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-emerald-700"
              >
                {SECTIONS.map((sec) => (
                  <option key={sec} value={sec}>
                    5-{sec}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="new-team" className="block text-xs font-bold text-slate-700 mb-1.5">
                Group / Team
              </label>
              <select
                id="new-team"
                value={team}
                onChange={(e) => setTeam(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white border border-emerald-300 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:border-emerald-700"
              >
                <option value="Team A">Team A</option>
                <option value="Team B">Team B</option>
                <option value="Team C">Team C</option>
                <option value="Team D">Team D</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="new-surname" className="block text-xs font-bold text-slate-700 mb-1.5">
                Surname (Last Name)
              </label>
              <input
                id="new-surname"
                type="text"
                value={surname}
                onChange={(e) => {
                  setSurname(e.target.value);
                  setError('');
                }}
                placeholder="DELA CRUZ"
                className="w-full px-3.5 py-2.5 bg-white border border-emerald-300 rounded-xl text-sm font-bold text-slate-900 uppercase focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="new-given" className="block text-xs font-bold text-slate-700 mb-1.5">
                Given Name
              </label>
              <input
                id="new-given"
                type="text"
                value={givenName}
                onChange={(e) => {
                  setGivenName(e.target.value);
                  setError('');
                }}
                placeholder="JUAN"
                className="w-full px-3.5 py-2.5 bg-white border border-emerald-300 rounded-xl text-sm font-bold text-slate-900 uppercase focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div>
              <label htmlFor="new-middle" className="block text-xs font-bold text-slate-700 mb-1.5">
                Middle Name (Optional)
              </label>
              <input
                id="new-middle"
                type="text"
                value={middleName}
                onChange={(e) => setMiddleName(e.target.value)}
                placeholder="-"
                className="w-full px-3.5 py-2.5 bg-white border border-emerald-300 rounded-xl text-sm font-semibold text-slate-900 uppercase focus:outline-none focus:border-emerald-700"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
            <div>
              <label htmlFor="new-score" className="block text-xs font-bold text-slate-700 mb-1.5">
                Exam Score (out of {totalItems})
              </label>
              <input
                id="new-score"
                type="number"
                min={0}
                max={totalItems}
                step={1}
                value={scoreInput}
                onChange={(e) => {
                  setScoreInput(e.target.value);
                  setError('');
                }}
                placeholder={`0 – ${totalItems}`}
                className="w-full px-3.5 py-2.5 bg-white border border-emerald-300 rounded-xl text-base font-extrabold text-slate-900 tabular-nums focus:outline-none focus:border-emerald-700"
              />
            </div>

            <div className="bg-emerald-50/80 border border-emerald-300 rounded-xl px-4 py-2.5 flex items-center justify-between shadow-[0_3px_0_0_#86efac]">
              <span className="text-xs font-bold text-emerald-800">Computed Percentage</span>
              <span className="text-lg font-extrabold text-emerald-900 tabular-nums">
                {previewPercentage !== null ? `${previewPercentage}%` : '—'}
              </span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-white border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700">
              {error}
            </div>
          )}

          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-3">
            <button type="button" onClick={onClose} className="btn-3d-white px-5 py-2.5 text-sm">
              Cancel
            </button>
            <button type="submit" className="btn-3d-primary px-6 py-2.5 text-sm">
              Stage Learner & Score
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
