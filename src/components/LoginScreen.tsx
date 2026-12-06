import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, KeyRound, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import type { AccountOption, AuthUser } from '../types/gradebook';

interface LoginScreenProps {
  accounts: AccountOption[];
  accountsLoading: boolean;
  onLoginSuccess: (user: AuthUser, token: string) => void;
}

export function LoginScreen({ accounts, accountsLoading, onLoginSuccess }: LoginScreenProps) {
  const [selectedAccountId, setSelectedAccountId] = useState<string>('');
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string>('');

  const activeAccountId = selectedAccountId || accounts[0]?.id || '';
  const selectedAccount = accounts.find((a) => a.id === activeAccountId);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!activeAccountId) {
      setErrorMessage('Please choose your teacher account from the dropdown.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your assigned password.');
      return;
    }

    setSubmitting(true);
    setErrorMessage('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountId: activeAccountId, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMessage(data?.error || 'Sign-in failed. Please check your password.');
        return;
      }
      setPassword('');
      onLoginSuccess(data.user as AuthUser, data.token as string);
    } catch {
      setErrorMessage('Unable to reach the authentication server. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-white-isometric flex flex-col justify-between px-4 py-8 sm:px-8">
      <div className="max-w-5xl w-full mx-auto flex items-center justify-between border-b border-slate-200/80 pb-4">
        <span className="text-lg font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
          MAPEH 5 Portal
        </span>
        <span className="text-xs font-semibold text-slate-500">
          NCCS Grade 5 · Term Examination Records
        </span>
      </div>

      <main className="w-full max-w-lg mx-auto my-10">
        <div className="glass-3d-panel rounded-2xl p-6 sm:p-9">
          <div className="flex items-start gap-4 mb-7">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-400 shadow-[0_4px_0_0_#4ade80] flex items-center justify-center shrink-0">
              <Lock className="w-5 h-5 text-emerald-700" />
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500 tracking-wide">
                Protected Teacher Access
              </p>
              <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight mt-0.5 text-balance">
                Grade 5 MAPEH Score Portal
              </h1>
              <p className="text-sm text-slate-600 mt-1">
                Select your teacher profile and enter your assigned password to view or manage Term 2 examination records.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="teacher-select"
                className="block text-sm font-bold text-slate-800 mb-2"
              >
                Teacher Name
              </label>
              <div className="relative">
                <UserCheck className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  id="teacher-select"
                  value={activeAccountId}
                  onChange={(e) => {
                    setSelectedAccountId(e.target.value);
                    setErrorMessage('');
                  }}
                  disabled={accountsLoading || submitting}
                  className="w-full pl-10 pr-4 py-3 bg-white border border-emerald-300 rounded-xl text-sm font-bold text-slate-900 shadow-[0_3px_0_0_#86efac] focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/15 transition-colors"
                >
                  {accountsLoading ? (
                    <option value="">Loading teacher directory...</option>
                  ) : (
                    accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.displayName} — {acc.roleLabel}
                      </option>
                    ))
                  )}
                </select>
              </div>
              {selectedAccount && (
                <p className="mt-2 text-xs text-slate-500 font-medium">
                  Access scope: <span className="text-slate-800 font-bold">{selectedAccount.roleLabel}</span>
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="teacher-password"
                className="block text-sm font-bold text-slate-800 mb-2"
              >
                Password
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-emerald-600 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="teacher-password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    setErrorMessage('');
                  }}
                  placeholder="Enter your teacher password"
                  autoComplete="current-password"
                  disabled={submitting}
                  className="w-full pl-10 pr-12 py-3 bg-white border border-emerald-300 rounded-xl text-sm font-semibold text-slate-900 placeholder:text-slate-400 shadow-[0_3px_0_0_#86efac] focus:outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-600/15 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="rounded-xl bg-white border border-red-300 px-4 py-3 text-sm font-semibold text-red-700 shadow-[0_3px_0_0_#fecaca]"
              >
                {errorMessage}
              </div>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={submitting || accountsLoading}
                className="btn-3d-primary w-full py-3.5 px-6 text-sm whitespace-nowrap"
              >
                {submitting ? 'Verifying Credentials...' : 'Unlock Examination Records'}
              </button>
            </div>
          </form>

          <div className="mt-7 pt-5 border-t border-slate-200/80 flex items-center gap-2.5 text-xs text-slate-500">
            <ShieldCheck className="w-4 h-4 text-slate-600 shrink-0" />
            <span>
              Section-isolated server authentication. Advisers receive read-only access strictly for their assigned Grade 5 section.
            </span>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-center text-xs text-slate-400 pt-4">
        MAPEH 5 NCCS · School Year 2026–2027
      </footer>
    </div>
  );
}
