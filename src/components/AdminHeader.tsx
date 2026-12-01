import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut } from 'lucide-react';
import { GateScannerQrHeaderButton } from './GateScannerQrBanner';

interface AdminHeaderProps {
  userEmail?: string;
  onSignOut?: () => void;
}

export const AdminHeader: React.FC<AdminHeaderProps> = ({ userEmail, onSignOut }) => {
  const location = useLocation();
  const isInvites = location.pathname.startsWith('/admin/invitations');
  const isAttendance = location.pathname.startsWith('/attendance');

  return (
    <header className="no-print border-b border-[#E7D9CB] bg-[#FFFDF9]/95 backdrop-blur-xs">
      <div className="mx-auto flex max-w-[1360px] flex-wrap items-center justify-between gap-4 px-6 py-4">
        <Link
          to="/"
          className="font-serif-display shrink-0 text-2xl font-bold tracking-tight text-[#2B4B3D] whitespace-nowrap"
        >
          Zephyr 2026
        </Link>

        <nav
          aria-label="Primary navigation"
          className="order-3 flex w-full items-center gap-3 border-t border-[#EFE3D6] pt-3 text-sm font-semibold text-[#5A6D64] md:order-2 md:w-auto md:border-t-0 md:pt-0"
        >
          <Link
            to="/admin/invitations"
            className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 transition-colors ${
              isInvites
                ? 'bg-[#E5F2EA] text-[#264739]'
                : 'hover:bg-[#F7EFE6] hover:text-[#264739]'
            }`}
          >
            Invitation Generator
          </Link>
          <Link
            to="/attendance"
            className={`whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 transition-colors ${
              isAttendance
                ? 'bg-[#FBECE3] text-[#7D4A31]'
                : 'hover:bg-[#F7EFE6] hover:text-[#264739]'
            }`}
          >
            Attendance Dashboard
          </Link>
          <Link
            to="/"
            className="whitespace-nowrap shrink-0 rounded-lg px-3 py-1.5 transition-colors hover:bg-[#F7EFE6] hover:text-[#264739]"
          >
            Home
          </Link>
        </nav>

        <div className="order-2 flex shrink-0 items-center gap-3 md:order-3">
          <GateScannerQrHeaderButton />
          {userEmail && (
            <span className="hidden rounded-lg bg-[#F5EDE4] px-3 py-1.5 text-xs font-medium text-[#5A6D64] lg:inline">
              {userEmail}
            </span>
          )}
          {onSignOut && (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-[#DECFC0] bg-white px-4 py-2 text-xs font-semibold text-[#3B5247] whitespace-nowrap transition-colors hover:bg-[#FBF3EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#3D6B57]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
