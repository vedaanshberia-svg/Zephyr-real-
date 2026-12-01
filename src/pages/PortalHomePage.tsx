import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, Calendar, Clock, FileSpreadsheet, MapPin } from 'lucide-react';
import { GateScannerQrHeaderButton, GateScannerQrStrip } from '../components/GateScannerQrBanner';
import { useAuth } from '../context/AuthContext';
import { getOwnerEventConfig } from '../lib/firestoreDb';
import { DEFAULT_EVENT_CONFIG, EventConfigData, formatDisplayVenue } from '../lib/zephyrLogic';

export const PortalHomePage: React.FC = () => {
  const { account } = useAuth();
  const [eventCfg, setEventCfg] = useState<EventConfigData>(DEFAULT_EVENT_CONFIG);
  const displayVenue = formatDisplayVenue(eventCfg.eventVenue);

  useEffect(() => {
    let active = true;
    if (!account?.ownerId) {
      setEventCfg(DEFAULT_EVENT_CONFIG);
      return;
    }
    getOwnerEventConfig(account.ownerId)
      .then((cfg) => {
        if (active) setEventCfg(cfg);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [account?.ownerId]);

  return (
    <div
      className="min-h-screen text-[#22322B]"
      style={{
        background:
          'radial-gradient(circle at 8% 10%, rgba(190, 224, 206, 0.42), transparent 36%), radial-gradient(circle at 92% 12%, rgba(248, 212, 190, 0.42), transparent 34%), radial-gradient(circle at 80% 88%, rgba(224, 212, 240, 0.34), transparent 36%), #FDF7F2',
      }}
    >
      <header className="border-b border-[#E7D9CB] bg-[#FFFDF9]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1180px] flex-wrap items-center justify-between gap-4 px-6 py-4">
          <Link
            to="/"
            className="font-serif-display shrink-0 text-2xl font-bold tracking-tight text-[#2B4B3D] whitespace-nowrap"
          >
            Zephyr 2026
          </Link>

          <nav
            aria-label="Portal navigation"
            className="flex flex-wrap items-center gap-3 text-sm font-semibold text-[#5A6D64]"
          >
            <GateScannerQrHeaderButton />
            <Link
              to="/admin/invitations"
              className="whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 transition-colors hover:bg-[#E5F2EA] hover:text-[#264739]"
            >
              Invitation Generator
            </Link>
            <Link
              to="/attendance"
              className="whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 transition-colors hover:bg-[#FBECE3] hover:text-[#7D4A31]"
            >
              Attendance Dashboard
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[1180px] px-6 py-10 lg:py-12">
        <GateScannerQrStrip />

        <div className="max-w-3xl">
          <p className="text-xs font-semibold tracking-[0.2em] text-[#9C5C38] uppercase">
            Sanskriti The Gurukul · Annual School Festival
          </p>
          <h1 className="font-serif-display mt-3 text-4xl font-bold tracking-tight text-[#22322B] sm:text-5xl [text-wrap:balance]">
            Zephyr 2026 Invitation Studio &amp; Attendance
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#4E6158]">
            Sign in with Google to generate personalized two-page invitations for Zephyr 2026, send them via Gmail, and track gate attendance.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3 text-sm text-[#3F534A]">
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4E2D9] bg-[#EFF7F2] px-3.5 py-1.5 font-medium">
              <Calendar className="h-4 w-4 text-[#4A7C66]" aria-hidden="true" />
              <span>{eventCfg.eventDate}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#ECD6C8] bg-[#FBF1EA] px-3.5 py-1.5 font-medium">
              <Clock className="h-4 w-4 text-[#B47353]" aria-hidden="true" />
              <span>{eventCfg.eventTime}</span>
            </span>
            {displayVenue && (
              <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#DDD4EB] bg-[#F4EFFA] px-3.5 py-1.5 font-medium">
                <MapPin className="h-4 w-4 text-[#756594]" aria-hidden="true" />
                <span>{displayVenue}</span>
              </span>
            )}
          </div>
        </div>

        <section
          aria-label="Festival dashboards"
          className="mt-12 grid gap-7 md:grid-cols-2"
        >
          <div className="flex flex-col justify-between rounded-2xl border border-[#CEE0D5] bg-gradient-to-br from-[#FFFDF9] to-[#EFF7F2] p-7 shadow-xs">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#DCEEE4] text-[#2F5947]">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="font-serif-display mt-4 text-3xl font-bold text-[#22322B]">
                Invitation Generator
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4B5E55]">
                Pick a date, type student names one by one or in bulk, and click Go to generate warm two-page pastel invitations ready to download.
              </p>
            </div>
            <div className="mt-6 border-t border-[#DCE8E0] pt-4">
              <Link
                to="/admin/invitations"
                className="inline-flex items-center gap-2 rounded-xl bg-[#3D6B57] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#315847]"
              >
                <span>Open Invitation Generator</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-[#EBD2C3] bg-gradient-to-br from-[#FFFDF9] to-[#FCF0E8] p-7 shadow-xs">
            <div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F6E1D3] text-[#8F5333]">
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="font-serif-display mt-4 text-3xl font-bold text-[#22322B]">
                Attendance Dashboard
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4B5E55]">
                View guest counts, mark 1 or 2 attendees for your invitations, export attendance records as CSV, or clear the dashboard in one click.
              </p>
            </div>
            <div className="mt-6 border-t border-[#EDD8CB] pt-4">
              <Link
                to="/attendance"
                className="inline-flex items-center gap-2 rounded-xl bg-[#A46342] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#8C5134]"
              >
                <span>Open Attendance Dashboard</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
