import type { ExamScoreRecord } from '../types/gradebook';

interface ScoreTableProps {
  records: ExamScoreRecord[];
  totalItems: number;
  canEdit: boolean;
  showSectionColumn: boolean;
  dirtyCodes: Set<string>;
  onScoreChange: (code: string, newScore: number) => void;
}

export function ScoreTable({
  records,
  totalItems,
  canEdit,
  showSectionColumn,
  dirtyCodes,
  onScoreChange,
}: ScoreTableProps) {
  if (records.length === 0) {
    return (
      <div className="glass-3d-panel rounded-2xl p-10 text-center">
        <p className="text-base font-extrabold text-slate-900">No Matching Learner Records</p>
        <p className="text-sm text-slate-500 mt-1">
          Try clearing your search filter or selecting another Grade 5 section.
        </p>
      </div>
    );
  }

  return (
    <div className="glass-3d-panel rounded-2xl overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-emerald-200 bg-emerald-50/85 text-xs font-bold text-emerald-900">
              <th className="py-3.5 pl-5 pr-3 w-20">Code</th>
              <th className="py-3.5 px-4">Learner Name</th>
              {showSectionColumn && <th className="py-3.5 px-4">Section</th>}
              <th className="py-3.5 px-4 text-right">Score ({totalItems})</th>
              <th className="py-3.5 pl-4 pr-6 text-right">Percentage</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-emerald-100 bg-white/85">
            {records.map((rec) => {
              const isEdited = dirtyCodes.has(rec.code);
              const isPassing = rec.percentage >= 75;
              return (
                <tr
                  key={rec.code}
                  className={`transition-colors ${
                    isEdited ? 'bg-amber-50/40' : 'hover:bg-slate-50/80'
                  }`}
                >
                  {/* Subtle 3-digit code so it is visible without distracting from exam scores */}
                  <td className="py-3 pl-5 pr-3 font-mono-code text-xs text-slate-400 select-all">
                    {rec.code}
                  </td>

                  <td className="py-3 px-4">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-[15px] font-bold text-slate-900">
                        {rec.surname}, {rec.givenName}
                      </span>
                      {isEdited && (
                        <span className="text-[11px] font-bold text-amber-700">
                          · Modified (Unsaved)
                        </span>
                      )}
                    </div>
                  </td>

                  {showSectionColumn && (
                    <td className="py-3 px-4 text-xs font-bold text-slate-500 whitespace-nowrap">
                      5-{rec.section}
                    </td>
                  )}

                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {canEdit ? (
                      <div className="inline-flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          max={totalItems}
                          step={1}
                          aria-label={`Score for ${rec.surname}, ${rec.givenName}`}
                          value={rec.score}
                          onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') return;
                            const num = Number(raw);
                            if (Number.isFinite(num) && num >= 0 && num <= totalItems) {
                              onScoreChange(rec.code, Math.round(num * 10) / 10);
                            }
                          }}
                          className="w-16 text-right px-2.5 py-1.5 bg-white border border-emerald-400 rounded-lg text-base font-extrabold text-slate-900 tabular-nums shadow-[0_2px_0_0_#86efac] focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/15"
                        />
                        <span className="text-xs font-semibold text-slate-400 tabular-nums">
                          / {totalItems}
                        </span>
                      </div>
                    ) : (
                      <span className="text-base font-extrabold text-slate-900 tabular-nums">
                        {rec.score}
                        <span className="text-xs font-semibold text-slate-400 ml-1">
                          / {totalItems}
                        </span>
                      </span>
                    )}
                  </td>

                  <td className="py-3 pl-4 pr-6 text-right whitespace-nowrap">
                    <span
                      className={`text-base font-extrabold tabular-nums ${
                        isPassing ? 'text-slate-900' : 'text-rose-700'
                      }`}
                    >
                      {rec.percentage.toFixed(rec.percentage % 1 === 0 ? 0 : 1)}%
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
