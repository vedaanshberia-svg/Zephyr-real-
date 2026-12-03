import React, { useEffect, useMemo, useState } from 'react';
import { Download, RefreshCw, Search, Trash2, UserCheck, Users, X } from 'lucide-react';
import { AdminAuthGate, AdminSessionContext } from '../components/AdminAuthGate';
import { AdminHeader } from '../components/AdminHeader';
import {
  AttendancePassOption,
  clearOwnerAttendance,
  markPassAttendance,
  subscribeOwnerPasses,
} from '../lib/firestoreDb';
import {
  AttendanceColorFilter,
  AttendancePeopleFilter,
  computeAttendanceStats,
  computeColorAttendanceBreakdown,
  filterAttendanceRecords,
  formatAttendanceCsv,
  formatEntryDatePart,
  formatEntryTimePart,
  getInvitationCardPalette,
  INVITATION_CARD_COLOR_OPTIONS,
  InvitationCardColor,
  normalizeCardColor,
  RealtimeAttendanceRecord,
} from '../lib/zephyrLogic';

type AttendanceRecord = RealtimeAttendanceRecord;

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

export const AttendancePage: React.FC = () => {
  return (
    <AdminAuthGate
      title="Attendance Dashboard"
      subtitle="Sign in with Google to record and track guest attendance for your Zephyr 2026 invitations."
    >
      {(session) => <AttendanceDashboard session={session} />}
    </AdminAuthGate>
  );
};

const AttendanceDashboard: React.FC<{ session: AdminSessionContext }> = ({ session }) => {
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [allRecords, setAllRecords] = useState<AttendanceRecord[]>([]);
  const [availableInvitations, setAvailableInvitations] = useState<AttendancePassOption[]>([]);
  const [selectedInvitationId, setSelectedInvitationId] = useState('');
  const [markingBusy, setMarkingBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncNonce, setSyncNonce] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  // Simple 1-click Clear Attendance Dashboard below table
  const [confirmClearAttendance, setConfirmClearAttendance] = useState(false);
  const [clearingAttendance, setClearingAttendance] = useState(false);

  // Search & filter bar (Guest Name, Unique ID, Check-In Status, Card Color)
  const [searchQuery, setSearchQuery] = useState('');
  const [peopleFilter, setPeopleFilter] = useState<AttendancePeopleFilter>('ENTERED');
  const [colorFilter, setColorFilter] = useState<AttendanceColorFilter>('ALL');

  useEffect(() => {
    setLoading(true);
    setErrorMsg('');

    if (session.account.ownerId === 'demo_organizer_zephyr') {
      const demoInitKey = 'zephyr_demo_attendance_passes_v1';
      let loaded: RealtimeAttendanceRecord[] | null = null;
      try {
        const raw = sessionStorage.getItem(demoInitKey);
        if (raw) loaded = JSON.parse(raw);
      } catch {
        loaded = null;
      }
      if (!loaded || !Array.isArray(loaded) || loaded.length === 0) {
        loaded = [
          {
            id: 'demo-pass-aarav',
            uniqueCode: 'ZEPHYR_26_AARAV_SHARMA_JRFK8E',
            firstName: 'Aarav',
            lastName: 'Sharma',
            studentClass: 'Class 8A',
            cardColor: 'red',
            eventDate: 'Wednesday, 23 December 2026',
            eventTime: '1:30 PM – 5:30 PM',
            maximumPeople: 2,
            admittedCount: 2,
            status: 'ACTIVE',
            statusLabel: 'Complete',
            submissionCount: 1,
            lastEntryAt: '2026-12-23T08:15:00.000Z',
            entries: [{ id: 'entry-1', peopleEntered: 2, entryTimestamp: '2026-12-23T08:15:00.000Z' }],
          },
          {
            id: 'demo-pass-diya',
            uniqueCode: 'ZEPHYR_26_DIYA_NAIR_W9X2LM',
            firstName: 'Diya',
            lastName: 'Nair',
            studentClass: 'Class 8A',
            cardColor: 'green',
            eventDate: 'Wednesday, 23 December 2026',
            eventTime: '1:30 PM – 5:30 PM',
            maximumPeople: 2,
            admittedCount: 1,
            status: 'ACTIVE',
            statusLabel: 'Partial',
            submissionCount: 1,
            lastEntryAt: '2026-12-23T08:30:00.000Z',
            entries: [{ id: 'entry-2', peopleEntered: 1, entryTimestamp: '2026-12-23T08:30:00.000Z' }],
          },
          {
            id: 'demo-pass-kabir',
            uniqueCode: 'ZEPHYR_26_KABIR_VERMA_P3M8QN',
            firstName: 'Kabir',
            lastName: 'Verma',
            studentClass: 'Class 8B',
            cardColor: 'blue',
            eventDate: 'Wednesday, 23 December 2026',
            eventTime: '1:30 PM – 5:30 PM',
            maximumPeople: 2,
            admittedCount: 0,
            status: 'ACTIVE',
            statusLabel: 'Unused',
            submissionCount: 0,
            lastEntryAt: null,
          },
          {
            id: 'demo-pass-vedaansh',
            uniqueCode: 'ZEPHYR_26_VEDAANSH_BERIA_7X9K2L',
            firstName: 'Vedaansh',
            lastName: 'Beria',
            studentClass: 'Class 8A',
            cardColor: 'green',
            eventDate: 'Wednesday, 23 December 2026',
            eventTime: '1:30 PM – 5:30 PM',
            maximumPeople: 2,
            admittedCount: 0,
            status: 'ACTIVE',
            statusLabel: 'Unused',
            submissionCount: 0,
            lastEntryAt: null,
          },
        ];
      }
      const entered = loaded.filter((r) => r.admittedCount > 0);
      const avail: AttendancePassOption[] = loaded
        .filter((r) => r.status === 'ACTIVE')
        .map((r) => ({
          id: r.id,
          uniqueCode: r.uniqueCode,
          firstName: r.firstName,
          lastName: r.lastName,
          cardColor: r.cardColor || 'green',
          eventDate: r.eventDate,
          eventTime: r.eventTime,
          admittedCount: r.admittedCount,
          maximumPeople: r.maximumPeople,
          status: r.status,
        }));

      setRecords(entered);
      setAllRecords(loaded);
      setAvailableInvitations(avail);
      setSelectedInvitationId((prev) =>
        avail.some((item) => item.id === prev) ? prev : avail[0]?.id || ''
      );
      setLoading(false);
      return () => {};
    }

    const unsubscribe = subscribeOwnerPasses(
      session.account.ownerId,
      ({ enteredRecords, allRecords: allPassRecords, availableInvitations: avail }) => {
        setRecords(enteredRecords);
        setAllRecords(allPassRecords);
        setAvailableInvitations(avail);
        setSelectedInvitationId((prev) =>
          avail.some((item) => item.id === prev) ? prev : avail[0]?.id || ''
        );
        setLoading(false);
      },
      (err) => {
        setErrorMsg(readableError(err, 'Unable to load attendance data.'));
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [session.account.ownerId, syncNonce]);

  const stats = useMemo(
    () =>
      computeAttendanceStats(
        records,
        records.map((r) => ({ peopleEntered: r.admittedCount }))
      ),
    [records]
  );

  const colorBreakdown = useMemo(
    () => computeColorAttendanceBreakdown(allRecords),
    [allRecords]
  );

  const handleMarkAttendance = async (passId: string, peopleEntered: 0 | 1 | 2) => {
    if (!passId) return;
    setMarkingBusy(`${passId}:${peopleEntered}`);
    setErrorMsg('');
    setStatusNotice('');
    try {
      if (session.account.ownerId === 'demo_organizer_zephyr') {
        const nowIso = new Date().toISOString();
        const updatedAll = allRecords.map((r) => {
          if (r.id !== passId) return r;
          const nextCount = peopleEntered;
          return {
            ...r,
            admittedCount: nextCount,
            statusLabel: (nextCount === 2 ? 'Complete' : nextCount === 1 ? 'Partial' : 'Unused') as any,
            lastEntryAt: nextCount === 0 ? null : nowIso,
            entries:
              nextCount === 0
                ? []
                : [{ id: `entry_${Date.now()}`, peopleEntered: nextCount, entryTimestamp: nowIso }],
          };
        });
        const updatedEntered = updatedAll.filter((r) => r.admittedCount > 0);
        const updatedAvail: AttendancePassOption[] = updatedAll
          .filter((r) => r.status === 'ACTIVE')
          .map((r) => ({
            id: r.id,
            uniqueCode: r.uniqueCode,
            firstName: r.firstName,
            lastName: r.lastName,
            cardColor: r.cardColor || 'green',
            eventDate: r.eventDate,
            eventTime: r.eventTime,
            admittedCount: r.admittedCount,
            maximumPeople: r.maximumPeople,
            status: r.status,
          }));
        setAllRecords(updatedAll);
        setRecords(updatedEntered);
        setAvailableInvitations(updatedAvail);
        try {
          sessionStorage.setItem('zephyr_demo_attendance_passes_v1', JSON.stringify(updatedAll));
        } catch {
          // ignore
        }
      } else {
        await markPassAttendance(passId, peopleEntered);
      }
      setStatusNotice(
        peopleEntered === 0
          ? 'Guest entry removed from attendance list.'
          : `Saved attendance: ${peopleEntered} ${peopleEntered === 1 ? 'person' : 'people'}.`
      );
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Could not update attendance.'));
    } finally {
      setMarkingBusy(null);
    }
  };

  const handleClearAttendance = async () => {
    setClearingAttendance(true);
    setErrorMsg('');
    setStatusNotice('');
    try {
      if (session.account.ownerId === 'demo_organizer_zephyr') {
        const resetAll = allRecords.map((r) => ({
          ...r,
          admittedCount: 0,
          statusLabel: 'Unused' as const,
          lastEntryAt: null,
          entries: [],
        }));
        const resetAvail: AttendancePassOption[] = resetAll
          .filter((r) => r.status === 'ACTIVE')
          .map((r) => ({
            id: r.id,
            uniqueCode: r.uniqueCode,
            firstName: r.firstName,
            lastName: r.lastName,
            cardColor: r.cardColor || 'green',
            eventDate: r.eventDate,
            eventTime: r.eventTime,
            admittedCount: 0,
            maximumPeople: r.maximumPeople,
            status: r.status,
          }));
        setAllRecords(resetAll);
        setRecords([]);
        setAvailableInvitations(resetAvail);
        try {
          sessionStorage.setItem('zephyr_demo_attendance_passes_v1', JSON.stringify(resetAll));
        } catch {
          // ignore
        }
      } else {
        await clearOwnerAttendance(session.account.ownerId);
      }
      setConfirmClearAttendance(false);
      setStatusNotice('Attendance dashboard cleared cleanly.');
    } catch (err: unknown) {
      setErrorMsg(readableError(err, 'Failed to clear attendance dashboard.'));
    } finally {
      setClearingAttendance(false);
    }
  };

  const filteredRecords = useMemo(
    () =>
      filterAttendanceRecords(allRecords, {
        searchQuery,
        peopleFilter,
        colorFilter,
      }),
    [allRecords, searchQuery, peopleFilter, colorFilter]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || peopleFilter !== 'ENTERED' || colorFilter !== 'ALL';

  const handleExportCsv = () => {
    const totalForCsv = hasActiveFilters
      ? filteredRecords.reduce((sum, rec) => sum + rec.admittedCount, 0)
      : stats.totalPeopleAdmitted;
    const csv = formatAttendanceCsv(filteredRecords, totalForCsv);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zephyr_2026_attendance.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    setStatusNotice(
      `Exported ${filteredRecords.length} attendance record${
        filteredRecords.length === 1 ? '' : 's'
      } to zephyr_2026_attendance.csv.`
    );
  };

  return (
    <div
      className="min-h-screen text-[#22322B]"
      style={{
        background:
          'radial-gradient(circle at 8% 10%, rgba(196, 228, 211, 0.35), transparent 34%), radial-gradient(circle at 92% 14%, rgba(248, 214, 194, 0.35), transparent 32%), #FDF7F2',
      }}
    >
      <AdminHeader userEmail={session.email} onSignOut={session.handleSignOut} />

      <main className="mx-auto max-w-[1360px] px-6 py-8">
        {/* Heading & Actions */}
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E7D9CB] pb-6">
          <div>
            <p className="text-xs font-semibold tracking-[0.2em] text-[#9C5C38] uppercase">
              Sanskriti The Gurukul · {session.fullName}
            </p>
            <h1 className="font-serif-display mt-1 text-3xl font-bold text-[#22322B] sm:text-4xl">
              ZEPHYR 2026 — ATTENDANCE DASHBOARD
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setStatusNotice('');
                setSyncNonce((n) => n + 1);
              }}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl border border-[#DECFC0] bg-white px-4 py-2 text-xs font-semibold text-[#3B5247] hover:bg-[#FAF4EC]"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              aria-label="Download attendance data as CSV"
              data-testid="attendance-export-csv"
              className="inline-flex items-center gap-2 rounded-xl bg-[#3D6B57] px-4 py-2 text-xs font-semibold text-white hover:bg-[#315847]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download CSV</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
          >
            {errorMsg}
          </div>
        )}

        {statusNotice && (
          <div className="mt-6 rounded-xl border border-[#C6DDD0] bg-[#EBF4EE] p-3.5 text-sm font-medium text-[#244335]">
            {statusNotice}
          </div>
        )}

        {/* Highlighted Pastel Metric + Breakdown */}
        <section aria-label="Attendance overview metrics" className="mt-6 grid gap-4 lg:grid-cols-12">
          <div className="flex flex-col justify-between rounded-2xl border border-[#BBD4C4] bg-gradient-to-br from-[#E5F2EA] to-[#D6E9DD] p-6 text-[#1E382C] lg:col-span-5">
            <div className="text-xs font-bold tracking-[0.16em] text-[#355E4B] uppercase">
              TOTAL PEOPLE WHO ENTERED
            </div>
            <div className="font-mono-tabular mt-3 text-5xl font-bold tracking-tight text-[#1E382C]">
              {stats.totalPeopleAdmitted}
            </div>
            <p className="mt-2 text-xs text-[#3C5C4E]">
              Live total across all recorded invitations (maximum 2 guests per invitation).
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 lg:col-span-7">
            <div className="rounded-2xl border border-[#E8CFC0] bg-[#FBF1EA] p-5">
              <div className="text-xs font-semibold text-[#7D4A31]">Unique IDs Entered</div>
              <div className="font-mono-tabular mt-2 text-3xl font-bold text-[#22322B]">
                {records.length}
              </div>
              <div className="mt-1 text-xs text-[#6E5243]">Recorded invitations</div>
            </div>

            <div className="rounded-2xl border border-[#DDD4EB] bg-[#F4EFFA] p-5">
              <div className="text-xs font-semibold text-[#5E4E7B]">1 Person Entries</div>
              <div className="font-mono-tabular mt-2 text-3xl font-bold text-[#5E4E7B]">
                {stats.partialCount}
              </div>
              <div className="mt-1 text-xs text-[#6B5D85]">1 admitted</div>
            </div>

            <div className="rounded-2xl border border-[#E5D3A8] bg-[#FAF1DA] p-5">
              <div className="text-xs font-semibold text-[#7F6128]">2 People Entries</div>
              <div className="font-mono-tabular mt-2 text-3xl font-bold text-[#2E5E48]">
                {stats.fullCount}
              </div>
              <div className="mt-1 text-xs text-[#705B32]">2 admitted</div>
            </div>
          </div>
        </section>

        {/* Invitation Color Breakdown Cards */}
        <section
          aria-label="Attendance by invitation color"
          data-testid="attendance-color-breakdown"
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3"
        >
          {INVITATION_CARD_COLOR_OPTIONS.map((opt) => {
            const data = colorBreakdown[opt.id];
            const isFiltered = colorFilter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setColorFilter((prev) => (prev === opt.id ? 'ALL' : opt.id))}
                data-testid={`attendance-color-card-${opt.id}`}
                aria-pressed={isFiltered}
                className={`group flex items-center justify-between rounded-xl border p-4 text-left transition-all ${
                  isFiltered
                    ? 'ring-2 ring-[#22322B] shadow-sm'
                    : 'hover:shadow-2xs'
                }`}
                style={{
                  backgroundColor: opt.noteCardBg,
                  borderColor: isFiltered ? opt.frameOuter : opt.noteCardBorder,
                }}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="flex h-8 w-8 items-center justify-center rounded-full border shadow-2xs"
                    style={{ backgroundColor: opt.swatchBg, borderColor: opt.swatchBorder }}
                  >
                    <span
                      className="h-3 w-3 rounded-full"
                      style={{ backgroundColor: opt.iconDate }}
                      aria-hidden="true"
                    />
                  </span>
                  <div>
                    <div
                      className="text-xs font-bold tracking-wide uppercase"
                      style={{ color: opt.headingText }}
                    >
                      {opt.label} Invitations
                    </div>
                    <div className="text-xs" style={{ color: opt.bodyText }}>
                      {data.enteredGuests} checked in ({data.totalInvited} invited)
                    </div>
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className="font-mono-tabular text-2xl font-bold"
                    style={{ color: opt.headingText }}
                  >
                    {data.peopleEntered}
                  </div>
                  <div
                    className="text-[10px] font-semibold tracking-wide uppercase"
                    style={{ color: opt.labelText }}
                  >
                    People
                  </div>
                </div>
              </button>
            );
          })}
        </section>

        {/* Simple Quick Attendance Entry for Generated Invitations */}
        <section
          aria-label="Record guest attendance"
          className="mt-6 rounded-2xl border border-[#E4D4C3] bg-[#FFFDF9] p-5 shadow-xs"
        >
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-[260px] flex-1">
              <label
                htmlFor="attendance-invite-select"
                className="block text-xs font-bold tracking-wider text-[#5A6D64] uppercase"
              >
                Mark Guest Attendance (Optional Quick Entry)
              </label>
              <select
                id="attendance-invite-select"
                value={selectedInvitationId}
                onChange={(e) => setSelectedInvitationId(e.target.value)}
                disabled={availableInvitations.length === 0}
                className="mt-1.5 w-full rounded-xl border border-[#DECFC0] bg-white px-3.5 py-2.5 text-sm font-medium text-[#22322B] focus:border-[#4A7C66] focus:outline-none disabled:bg-[#FAF4EC]"
              >
                {availableInvitations.length === 0 ? (
                  <option value="">No invitations created yet — generate one in Invitation Studio</option>
                ) : (
                  availableInvitations.map((inv) => {
                    const pal = getInvitationCardPalette(inv.cardColor);
                    return (
                      <option key={inv.id} value={inv.id}>
                        {[inv.firstName, inv.lastName].filter(Boolean).join(' ')} · {inv.uniqueCode} [{pal.label}] (
                        {inv.admittedCount > 0 ? `${inv.admittedCount} entered` : 'Not marked'})
                      </option>
                    );
                  })
                )}
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={!selectedInvitationId || Boolean(markingBusy)}
                onClick={() => handleMarkAttendance(selectedInvitationId, 1)}
                className="inline-flex items-center gap-2 rounded-xl border border-[#DDD4EB] bg-[#F4EFFA] px-4 py-2.5 text-xs font-bold text-[#5E4E7B] transition-colors hover:bg-[#EAE1F5] disabled:opacity-50"
              >
                <UserCheck className="h-4 w-4" aria-hidden="true" />
                <span>Mark 1 Person</span>
              </button>

              <button
                type="button"
                disabled={!selectedInvitationId || Boolean(markingBusy)}
                onClick={() => handleMarkAttendance(selectedInvitationId, 2)}
                className="inline-flex items-center gap-2 rounded-xl bg-[#3D6B57] px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-[#315847] disabled:opacity-50"
              >
                <Users className="h-4 w-4" aria-hidden="true" />
                <span>Mark 2 People</span>
              </button>
            </div>
          </div>
        </section>

        {/* Entered Guests Table + Simple Clear Attendance Dashboard Directly Below */}
        <section className="mt-6 overflow-hidden rounded-2xl border border-[#E4D4C3] bg-[#FFFDF9] shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EFE3D6] px-6 py-4">
            <div className="flex flex-1 flex-wrap items-center gap-3">
              <div className="relative min-w-[220px] max-w-md flex-1">
                <Search
                  className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#8C7B6B]"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  aria-label="Search guest names, card colors, or unique IDs to verify check-in status"
                  data-testid="attendance-search-input"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search guest name, card color, class, or Unique ID..."
                  className="w-full rounded-xl border border-[#DECFC0] bg-white py-2.5 pr-8 pl-10 text-sm text-[#22322B] focus:border-[#4A7C66] focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    aria-label="Clear search text"
                    onClick={() => setSearchQuery('')}
                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-[#8C7B6B] hover:text-[#22322B]"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <select
                aria-label="Filter by check-in status or people entered"
                data-testid="attendance-people-filter"
                value={peopleFilter}
                onChange={(e) => setPeopleFilter(e.target.value as AttendancePeopleFilter)}
                className="rounded-xl border border-[#DECFC0] bg-white px-3 py-2.5 text-xs font-semibold text-[#364940] focus:border-[#4A7C66] focus:outline-none"
              >
                <option value="ENTERED">Checked In (1 &amp; 2)</option>
                <option value="ALL">All Invited Guests</option>
                <option value="1">1 Person Checked In</option>
                <option value="2">2 People Checked In</option>
                <option value="NOT_CHECKED_IN">Not Checked In</option>
                <option value="REVOKED">Revoked Passes</option>
              </select>

              <select
                aria-label="Filter by invitation card color"
                data-testid="attendance-color-filter"
                value={colorFilter}
                onChange={(e) => setColorFilter(e.target.value as AttendanceColorFilter)}
                className="rounded-xl border border-[#DECFC0] bg-white px-3 py-2.5 text-xs font-semibold text-[#364940] focus:border-[#4A7C66] focus:outline-none"
              >
                <option value="ALL">All Colors</option>
                <option value="green">Green Cards</option>
                <option value="red">Red Cards</option>
                <option value="blue">Blue Cards</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setPeopleFilter('ENTERED');
                    setColorFilter('ALL');
                  }}
                  className="rounded-xl border border-[#DECFC0] bg-white px-3 py-2.5 text-xs font-semibold text-[#9C5C38] hover:bg-[#FAF4EC]"
                >
                  Clear Filters
                </button>
              )}
            </div>

            <span className="text-xs font-medium text-[#5A6D64]">
              Showing {filteredRecords.length}
              {hasActiveFilters ? ` of ${allRecords.length} total` : ''} guest
              {filteredRecords.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#EFE3D6] bg-[#FAF4EC] text-xs font-semibold tracking-wider text-[#5A6D64] uppercase">
                  <th className="px-5 py-3.5">Serial No.</th>
                  <th className="px-5 py-3.5">Guest Name</th>
                  <th className="px-5 py-3.5">Invitation Color</th>
                  <th className="px-5 py-3.5">Unique ID</th>
                  <th className="px-5 py-3.5">Check-In Status</th>
                  <th className="px-5 py-3.5 text-right">People Entered</th>
                  <th className="px-5 py-3.5">Date</th>
                  <th className="px-5 py-3.5">Entry Time</th>
                  <th className="px-5 py-3.5 text-right">Update</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3E9DF]">
                {loading && allRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-10 text-center text-sm text-[#5E6F66]">
                      Loading attendance records...
                    </td>
                  </tr>
                ) : filteredRecords.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-5 py-10 text-center text-sm text-[#5E6F66]">
                      {allRecords.length === 0
                        ? 'No attendance entries recorded yet.'
                        : searchQuery.trim()
                        ? `No guest found matching "${searchQuery.trim()}".`
                        : 'No matching guest entries found.'}
                    </td>
                  </tr>
                ) : (
                  filteredRecords.map((rec, idx) => {
                    const isRevoked = rec.status === 'REVOKED';
                    const pal = getInvitationCardPalette(rec.cardColor);
                    const statusBadge = isRevoked
                      ? {
                          label: 'Revoked',
                          cls: 'border-rose-200 bg-rose-50 text-rose-700',
                        }
                      : rec.admittedCount === 2
                      ? {
                          label: 'Checked In (2)',
                          cls: 'border-[#BBD4C4] bg-[#E5F2EA] text-[#2E5243]',
                        }
                      : rec.admittedCount === 1
                      ? {
                          label: 'Checked In (1)',
                          cls: 'border-[#D6C8E6] bg-[#F4EFFA] text-[#5E4E7B]',
                        }
                      : {
                          label: 'Not Checked In',
                          cls: 'border-[#E5D3A8] bg-[#FAF1DA] text-[#7F6128]',
                        };

                    return (
                      <tr key={rec.id} className="hover:bg-[#FAF4EC]/75">
                        <td className="font-mono-tabular px-5 py-3.5 text-xs text-[#6B7C73]">
                          {idx + 1}
                        </td>
                        <td className="px-5 py-3.5 font-semibold text-[#22322B]">
                          <div>{[rec.firstName, rec.lastName].filter(Boolean).join(' ')}</div>
                          {rec.studentClass && (
                            <div className="mt-0.5 text-xs font-normal text-[#5A6D64]">
                              {rec.studentClass}
                            </div>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            data-testid={`attendance-color-badge-${rec.id}`}
                            className="inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap"
                            style={{
                              backgroundColor: pal.swatchBg,
                              borderColor: pal.swatchBorder,
                              color: pal.headingText,
                            }}
                          >
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: pal.iconDate }}
                              aria-hidden="true"
                            />
                            <span>{pal.label}</span>
                          </span>
                        </td>
                        <td className="font-mono-tabular px-5 py-3.5 text-xs font-semibold text-[#2E5243]">
                          {rec.uniqueCode}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${statusBadge.cls}`}
                          >
                            {statusBadge.label}
                          </span>
                        </td>
                        <td className="font-mono-tabular px-5 py-3.5 text-right text-base font-bold text-[#22322B]">
                          {rec.admittedCount}
                        </td>
                        <td className="font-mono-tabular px-5 py-3.5 text-xs text-[#55685F]">
                          {rec.lastEntryAt ? formatEntryDatePart(rec.lastEntryAt) : '—'}
                        </td>
                        <td className="font-mono-tabular px-5 py-3.5 text-xs text-[#55685F]">
                          {rec.lastEntryAt ? formatEntryTimePart(rec.lastEntryAt) : '—'}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleMarkAttendance(rec.id, 1)}
                              disabled={Boolean(markingBusy) || isRevoked}
                              className={`rounded-lg border px-2 py-1 text-xs font-semibold disabled:opacity-45 ${
                                rec.admittedCount === 1
                                  ? 'border-[#5E4E7B] bg-[#EFEAF6] text-[#5E4E7B]'
                                  : 'border-[#DECFC0] bg-white text-[#4A5E54] hover:bg-[#FAF4EC]'
                              }`}
                            >
                              1
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkAttendance(rec.id, 2)}
                              disabled={Boolean(markingBusy) || isRevoked}
                              className={`rounded-lg border px-2 py-1 text-xs font-semibold disabled:opacity-45 ${
                                rec.admittedCount === 2
                                  ? 'border-[#3D6B57] bg-[#E5F2EA] text-[#2E5243]'
                                  : 'border-[#DECFC0] bg-white text-[#4A5E54] hover:bg-[#FAF4EC]'
                              }`}
                            >
                              2
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkAttendance(rec.id, 0)}
                              disabled={Boolean(markingBusy) || rec.admittedCount === 0}
                              aria-label={`Remove attendance for ${rec.firstName} ${rec.lastName}`}
                              className="rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-45"
                            >
                              Clear
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-[#E2D2C1] bg-[#FAF4EC]">
                  <td
                    colSpan={9}
                    className="px-5 py-4 text-right text-sm font-bold tracking-wide text-[#2E5243]"
                  >
                    TOTAL PEOPLE WHO ENTERED:{' '}
                    <span className="font-mono-tabular ml-2 text-lg">
                      {stats.totalPeopleAdmitted}
                    </span>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          {/* Simple Clear Attendance Dashboard bar directly below the Attendance table */}
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E7D9CB] bg-[#FCF7F2] px-6 py-4">
            <p className="text-xs text-[#5A6D64]">
              Reset all recorded attendance counts back to zero without deleting your generated invitations.
            </p>

            {!confirmClearAttendance ? (
              <button
                type="button"
                disabled={records.length === 0 || clearingAttendance}
                onClick={() => setConfirmClearAttendance(true)}
                className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-800 transition-colors hover:bg-rose-100 disabled:opacity-45"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Clear Attendance Dashboard</span>
              </button>
            ) : (
              <div className="flex items-center gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2">
                <span className="text-xs font-semibold text-rose-900">
                  Clear all attendance records?
                </span>
                <button
                  type="button"
                  disabled={clearingAttendance}
                  onClick={handleClearAttendance}
                  className="rounded-lg bg-rose-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 disabled:opacity-50"
                >
                  {clearingAttendance ? 'Clearing...' : 'Yes, Clear Attendance'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAttendance(false)}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
};
