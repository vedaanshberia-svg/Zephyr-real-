import React, { useState } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { primeSoundEffects } from '../lib/soundEffects';
import { verifyGateSecurityCode } from '../lib/zephyrLogic';

const SESSION_UNLOCK_KEY = 'zephyr_gate_scanner_unlocked_v1';

export function isWebsiteSecurityUnlocked(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export const WebsiteSecurityGate: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [unlocked, setUnlocked] = useState<boolean>(() => isWebsiteSecurityUnlocked());
  const [codeInput, setCodeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  if (unlocked) return <>{children}</>;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    primeSoundEffects();
    if (verifyGateSecurityCode(codeInput)) {
      try {
        window.sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
      } catch {
        // Continue in memory when session storage is unavailable.
      }
      setErrorMsg('');
      setUnlocked(true);
    } else {
      setErrorMsg('Incorrect access code. Please try again.');
    }
  };

  return (
    <main
      className="flex min-h-screen items-center justify-center px-4 py-10 font-sans text-[#22322B]"
      style={{
        background:
          'radial-gradient(circle at 12% 14%, rgba(190, 224, 206, 0.42), transparent 36%), radial-gradient(circle at 88% 16%, rgba(248, 212, 190, 0.42), transparent 34%), #FDF7F2',
      }}
    >
      <section
        aria-label="Gate Scanner Access Code"
        data-testid="website-security-login"
        className="w-full max-w-sm rounded-2xl border border-[#DCE8E0] bg-[#FFFDF9] p-6 shadow-md"
      >
        <div className="mb-4 flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E5F2EA] text-[#2B4B3D]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-semibold tracking-[0.14em] text-[#2F5947] uppercase">
              Zephyr 2026 · Gate Volunteers
            </p>
            <h1 className="font-serif-display text-2xl font-bold text-[#22322B]">
              Enter Access Code
            </h1>
          </div>
        </div>
        <p className="mb-4 flex items-center gap-1.5 text-xs text-[#4E6158]">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#3D6B57]" aria-hidden="true" />
          <span>No Google sign-in or personal account is required. Enter the gate code to open the scanner.</span>
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="website-security-code"
              className="block text-xs font-semibold tracking-wide text-[#5A6D64] uppercase"
            >
              Gate Access Code
            </label>
            <input
              id="website-security-code"
              data-testid="website-security-code-input"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              autoFocus
              value={codeInput}
              onChange={(e) => {
                setCodeInput(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              placeholder="Enter gate access code"
              className="font-mono-tabular mt-1.5 w-full rounded-xl border border-[#D4DDD7] bg-white px-3.5 py-2.5 text-base font-semibold tracking-widest text-[#22322B] focus:border-[#2B4B3D] focus:outline-none"
            />
          </div>
          {errorMsg && (
            <div
              role="alert"
              data-testid="website-security-error"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
            >
              {errorMsg}
            </div>
          )}
          <button
            type="submit"
            data-testid="website-security-submit-btn"
            className="w-full rounded-xl bg-[#2B4B3D] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#213B30]"
          >
            Continue to Scanner
          </button>
        </form>
      </section>
    </main>
  );
};
