import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { WebsiteSecurityGate } from './components/WebsiteSecurityGate';
import { CheckInPage } from './pages/CheckInPage';

const ScannerPage = lazy(() =>
  import('./pages/ScannerPage').then((m) => ({ default: m.ScannerPage }))
);
const AuthProvider = lazy(() =>
  import('./context/AuthContext').then((m) => ({ default: m.AuthProvider }))
);
const PortalHomePage = lazy(() =>
  import('./pages/PortalHomePage').then((m) => ({ default: m.PortalHomePage }))
);
const AdminInvitationsPage = lazy(() =>
  import('./pages/AdminInvitationsPage').then((m) => ({ default: m.AdminInvitationsPage }))
);
const AttendancePage = lazy(() =>
  import('./pages/AttendancePage').then((m) => ({ default: m.AttendancePage }))
);

const AdminRouteFallback: React.FC = () => (
  <div
    className="flex min-h-screen items-center justify-center px-6 text-sm font-medium text-[#5A6D64]"
    style={{ backgroundColor: '#FDF7F2' }}
  >
    Loading Zephyr 2026...
  </div>
);

function withAdminAuth(element: React.ReactNode): React.ReactNode {
  return (
    <Suspense fallback={<AdminRouteFallback />}>
      <AuthProvider>{element}</AuthProvider>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BrowserRouter>
        <Routes>
          {/* Public volunteer scanner: access code only, never Google/account sign-in. */}
          <Route
            path="/scanner"
            element={
              <WebsiteSecurityGate>
                <Suspense fallback={<AdminRouteFallback />}>
                  <ScannerPage />
                </Suspense>
              </WebsiteSecurityGate>
            }
          />

          {/* Invitation QR check-in routes retain their own pass verification/code step. */}
          <Route path="/check-in/:uniqueId" element={<CheckInPage />} />
          <Route path="/gate" element={<CheckInPage />} />
          <Route path="/gate/:uniqueId" element={<CheckInPage />} />

          {/* Organizer Studio and Attendance Dashboard remain Google-authenticated. */}
          <Route path="/" element={withAdminAuth(<PortalHomePage />)} />
          <Route path="/admin/invitations" element={withAdminAuth(<AdminInvitationsPage />)} />
          <Route path="/attendance" element={withAdminAuth(<AttendancePage />)} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ErrorBoundary>
  );
}
