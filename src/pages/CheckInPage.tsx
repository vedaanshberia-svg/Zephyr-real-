import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Lock, ScanLine } from 'lucide-react';
import {
  getPublicPassByToken,
  PublicGatePass,
  recordGatePassEntry,
} from '../lib/publicPassDb';
import {
  formatEntryDatePart,
  formatEntryTimePart,
  getInvitationCardPalette,
  parseScannedPassUrl,
  verifyGateSecurityCode,
} from '../lib/zephyrLogic';

function readableError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed.error === 'string') return parsed.error;
    } catch {
      // plain error message
    }
    return err.message || fallback;
  }
  return fallback;
}

function parseGateLookupInput(rawInput: string, rawToken: string): {
  uniqueCode: string;
  token: string;
} {
  const parsed = parseScannedPassUrl(rawInput, rawToken);
  if (parsed) return parsed;
  return { uniqueCode: rawInput.trim(), token: rawToken.trim() };
}

export const CheckInPage: React.FC = () => {
  const navigate = useNavigate();
  const { uniqueId } = useParams<{ uniqueId: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [securityUnlocked, setSecurityUnlocked] = useState(false);
  const [securityCodeInput, setSecurityCodeInput] = useState('');
  const [securityCodeError, setSecurityCodeError] = useState('');

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [pass, setPass] = useState<PublicGatePass | null>(null);
  const [totalCount, setTotalCount] = useState<number>(0);

  const [selectedPeople, setSelectedPeople] = useState<1 | 2>(1);
  const [admitBusy, setAdmitBusy] = useState(false);
  const [admitError, setAdmitError] = useState('');
  const [justRecorded, setJustRecorded] = useState<{
    peopleEntered: 1 | 2;
    entryTimestamp: string;
    totalCount: number;
  } | null>(null);

  const [lookupInput, setLookupInput] = useState(uniqueId || '');
  const [lookupToken, setLookupToken] = useState(token || '');
  const [lookupError, setLookupError] = useState('');

  const isStandaloneLookup = !uniqueId || !token;

  useEffect(() => {
    document.title = securityUnlocked ? 'Gate Entry Form' : 'Gate Security Code';
  }, [securityUnlocked]);

  useEffect(() => {
    if (!justRecorded) return;
    const timerId = window.setTimeout(() => {
      navigate('/scanner', { replace: true });
    }, 2500);
    return () => {
      window.clearTimeout(timerId);
    };
  }, [justRecorded, navigate]);

  useEffect(() => {
    let active = true;
    if (!securityUnlocked || !uniqueId || !token) {
      setPass(null);
      setTotalCount(0);
      setLoading(false);
      setErrorMsg('');
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setAdmitError('');
    setJustRecorded(null);

    getPublicPassByToken(uniqueId, token)
      .then((found) => {
        if (!active) return;
        if (!found) {
          setErrorMsg('No valid pass matches this Unique ID.');
          return;
        }
        setPass(found.pass);
        setTotalCount(found.totalCount);
        setSelectedPeople(found.pass.admittedCount === 2 ? 2 : 1);
      })
      .catch((err: unknown) => {
        if (active) {
          setErrorMsg(readableError(err, 'Unable to load pass details.'));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [uniqueId, token, securityUnlocked]);

  const handleSecuritySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (verifyGateSecurityCode(securityCodeInput)) {
      setSecurityCodeError('');
      setSecurityUnlocked(true);
    } else {
      setSecurityCodeError('Incorrect security code. Please try again.');
    }
  };

  const handleManualLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    const { uniqueCode, token: resolvedToken } = parseGateLookupInput(lookupInput, lookupToken);
    if (!uniqueCode) {
      setLookupError('Enter a Unique ID or paste the QR Pass URL.');
      return;
    }
    if (!resolvedToken) {
      setLookupError('Enter the pass token or paste the full QR URL.');
      return;
    }
    navigate(`/gate/${encodeURIComponent(uniqueCode)}?token=${encodeURIComponent(resolvedToken)}`);
  };

  const handleEnterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pass || admitBusy || pass.status === 'REVOKED') return;
    const count: 1 | 2 = selectedPeople === 2 ? 2 : 1;
    setAdmitBusy(true);
    setAdmitError('');
    try {
      const updated = await recordGatePassEntry(pass.passId, count);
      const recordedTime = updated.pass.entryTimestamp || new Date().toISOString();
      setPass(updated.pass);
      setTotalCount(updated.totalCount);
      setJustRecorded({
        peopleEntered: count,
        entryTimestamp: recordedTime,
        totalCount: updated.totalCount,
      });
    } catch (err: unknown) {
      setAdmitError(readableError(err, 'Unable to save entry right now.'));
    } finally {
      setAdmitBusy(false);
    }
  };

  const displayName = pass
    ? [pass.firstName, pass.lastName].filter(Boolean).join(' ').trim() || 'Guest'
    : '';
  const activeCount = justRecorded?.peopleEntered ?? pass?.admittedCount ?? 0;
  const activeTimestamp = justRecorded?.entryTimestamp ?? pass?.entryTimestamp ?? null;
  const activeTotalCount = justRecorded?.totalCount ?? totalCount;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10 font-sans text-slate-900">
      <div className="mx-auto w-full max-w-md">
        {!securityUnlocked ? (
          <section
            aria-label="Security Code Verification"
            className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs"
          >
            <div className="mb-4 flex items-center gap-2">
              <Lock className="h-4 w-4 text-slate-700" aria-hidden="true" />
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                Enter Security Code
              </h1>
            </div>

            <form onSubmit={handleSecuritySubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="gate-security-code"
                  className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
                >
                  Security Code
                </label>
                <input
                  id="gate-security-code"
                  data-testid="gate-security-code-input"
                  type="password"
                  inputMode="numeric"
                  autoComplete="off"
                  autoFocus
                  value={securityCodeInput}
                  onChange={(e) => {
                    setSecurityCodeInput(e.target.value);
                    if (securityCodeError) setSecurityCodeError('');
                  }}
                  placeholder="Enter security code"
                  className="font-mono-tabular mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base font-semibold tracking-widest text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              {securityCodeError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {securityCodeError}
                </div>
              )}

              <button
                type="submit"
                data-testid="gate-security-submit-btn"
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Verify &amp; Continue
              </button>
            </form>
          </section>
        ) : (
          <>
            <div className="mb-5">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">Gate Entry Form</h1>
            </div>

            {loading && (
              <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600 shadow-2xs">
                Loading pass...
              </div>
            )}

            {!loading && isStandaloneLookup && (
              <section
                aria-label="Unique ID Lookup"
                className="rounded-xl border border-slate-200 bg-white p-6 shadow-2xs"
              >
            <form onSubmit={handleManualLookupSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="gate-lookup-id"
                  className="block text-sm font-medium text-slate-700"
                >
                  Unique ID or QR URL
                </label>
                <input
                  id="gate-lookup-id"
                  type="text"
                  value={lookupInput}
                  onChange={(e) => setLookupInput(e.target.value)}
                  placeholder="ZEPHYR_26_..."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>

              {!lookupInput.includes('token=') && (
                <div>
                  <label
                    htmlFor="gate-lookup-token"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Pass Token
                  </label>
                  <input
                    id="gate-lookup-token"
                    type="text"
                    value={lookupToken}
                    onChange={(e) => setLookupToken(e.target.value)}
                    placeholder="Paste pass token"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              )}

              {lookupError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {lookupError}
                </div>
              )}

              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800"
              >
                Open Form
              </button>
            </form>
          </section>
        )}

        {!loading && !isStandaloneLookup && errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-white p-6 text-center shadow-2xs"
          >
            <AlertCircle className="mx-auto h-8 w-8 text-rose-600" aria-hidden="true" />
            <h2 className="mt-2.5 text-base font-semibold text-slate-900">Pass Not Found</h2>
            <p className="mt-1 text-sm text-slate-600">{errorMsg}</p>
            <button
              type="button"
              onClick={() => navigate('/scanner')}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
            >
              <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to QR Scanner</span>
            </button>
          </div>
        )}

        {!loading && !errorMsg && pass && justRecorded && (
          <section
            role="status"
            aria-label="Check-in Successful"
            data-testid="gate-entry-confirmed"
            className="rounded-xl border border-emerald-200 bg-white p-7 text-center shadow-2xs"
          >
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" aria-hidden="true" />
            <h2
              data-testid="gate-logged-in-message"
              className="mt-3 text-xl font-bold tracking-tight text-slate-900"
            >
              Check-in Successful
            </h2>
            <p className="mt-2 text-xs font-medium text-slate-500">
              Returning to QR scanner...
            </p>
            <Link
              to="/scanner"
              data-testid="gate-return-scanner-link"
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
            >
              <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Scan Next QR Code</span>
            </Link>
          </section>
        )}

        {!loading && !errorMsg && pass && !justRecorded && (
          <div className="space-y-4">
            <form
              onSubmit={handleEnterSubmit}
              aria-label="Gate Entry Form"
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-2xs"
            >
              <div>
                <label
                  htmlFor="gate-name-field"
                  className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
                >
                  Name
                </label>
                <input
                  id="gate-name-field"
                  data-testid="gate-guest-name"
                  type="text"
                  readOnly
                  value={displayName}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-base font-semibold text-slate-900 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {pass.studentClass && (
                  <div>
                    <label
                      htmlFor="gate-class-field"
                      className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
                    >
                      Class
                    </label>
                    <input
                      id="gate-class-field"
                      data-testid="gate-guest-class"
                      type="text"
                      readOnly
                      value={pass.studentClass}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-800 focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <span className="block text-xs font-semibold tracking-wide text-slate-500 uppercase">
                    Invitation Color
                  </span>
                  {(() => {
                    const pal = getInvitationCardPalette(pass.cardColor);
                    return (
                      <div
                        data-testid="gate-guest-color"
                        className="mt-1 inline-flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold"
                        style={{
                          backgroundColor: pal.swatchBg,
                          borderColor: pal.swatchBorder,
                          color: pal.headingText,
                        }}
                      >
                        <span
                          className="h-3 w-3 rounded-full border"
                          style={{
                            backgroundColor: pal.iconDate,
                            borderColor: pal.headingText,
                          }}
                          aria-hidden="true"
                        />
                        <span>{pal.label}</span>
                      </div>
                    );
                  })()}
                </div>
              </div>

              <div>
                <label
                  htmlFor="gate-unique-id-field"
                  className="block text-xs font-semibold tracking-wide text-slate-500 uppercase"
                >
                  Unique ID
                </label>
                <input
                  id="gate-unique-id-field"
                  data-testid="checkin-unique-id"
                  type="text"
                  readOnly
                  value={pass.uniqueCode}
                  className="font-mono-tabular mt-1 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900 focus:outline-none"
                />
              </div>

              {pass.status === 'REVOKED' ? (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-medium text-rose-800"
                >
                  This Unique ID has been revoked.
                </div>
              ) : pass.admittedCount > 0 ? (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-3 text-sm font-semibold text-rose-800"
                >
                  QR Code Already Scanned — this one-time pass has already been used.
                </div>
              ) : (
                <>
                  <fieldset>
                    <legend className="block text-xs font-semibold tracking-wide text-slate-500 uppercase">
                      How many people entered
                    </legend>
                    <div
                      role="radiogroup"
                      aria-label="How many people entered"
                      className="mt-1.5 grid grid-cols-2 gap-3"
                    >
                      <button
                        type="button"
                        role="radio"
                        aria-checked={selectedPeople === 1}
                        disabled={admitBusy}
                        onClick={() => setSelectedPeople(1)}
                        className={`rounded-lg border px-3 py-3 text-center text-sm font-semibold transition-colors ${
                          selectedPeople === 1
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        1 Person
                      </button>

                      <button
                        type="button"
                        role="radio"
                        aria-checked={selectedPeople === 2}
                        disabled={admitBusy}
                        onClick={() => setSelectedPeople(2)}
                        className={`rounded-lg border px-3 py-3 text-center text-sm font-semibold transition-colors ${
                          selectedPeople === 2
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        2 People
                      </button>
                    </div>
                  </fieldset>

                  <button
                    type="submit"
                    data-testid="gate-enter-btn"
                    disabled={admitBusy}
                    className="w-full rounded-lg bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60"
                  >
                    {admitBusy ? 'Saving...' : 'Enter'}
                  </button>
                </>
              )}

              {admitError && (
                <div
                  role="alert"
                  className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700"
                >
                  {admitError}
                </div>
              )}
            </form>

            {activeCount > 0 && (
              <section
                role="status"
                aria-label="Previous Entry Record Summary"
                data-testid="gate-previous-entry"
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                  <span>Previous Check-In Recorded</span>
                </div>

                <dl className="mt-3 divide-y divide-slate-100 text-sm">
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-slate-500">Entered via Unique ID</dt>
                    <dd
                      data-testid="gate-people-entered"
                      className="font-semibold text-slate-900"
                    >
                      {activeCount} {activeCount === 1 ? 'Person' : 'People'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-slate-500">Entry Time</dt>
                    <dd
                      data-testid="gate-entry-time"
                      className="font-mono-tabular font-semibold text-slate-900"
                    >
                      {activeTimestamp
                        ? `${formatEntryTimePart(activeTimestamp)} (${formatEntryDatePart(
                            activeTimestamp
                          )})`
                        : '—'}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <dt className="text-slate-500">Total Count</dt>
                    <dd
                      data-testid="gate-total-count"
                      className="font-mono-tabular text-base font-bold text-slate-900"
                    >
                      {activeTotalCount}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
          </div>
            )}
          </>
        )}
      </div>
    </main>
  );
};
