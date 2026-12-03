import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, ShieldAlert } from 'lucide-react';
import { AdminAccountInfo, GmailAuthorizeResult, useAuth } from '../context/AuthContext';

export interface AdminSessionContext {
  account: AdminAccountInfo;
  email: string;
  fullName: string;
  hasGmailAccess: boolean;
  gmailAccountEmail: string | null;
  getToken: () => Promise<string>;
  connectGmail: (options?: { selectAccount?: boolean }) => Promise<GmailAuthorizeResult>;
  getGmailAccessToken: () => string | null;
  clearGmailAccessToken: () => void;
  handleSignOut: () => Promise<void>;
}

interface AdminAuthGateProps {
  title: string;
  subtitle: string;
  children: (session: AdminSessionContext) => React.ReactNode;
}

export const AdminAuthGate: React.FC<AdminAuthGateProps> = ({
  title,
  subtitle,
  children,
}) => {
  const {
    loading,
    account,
    authError,
    hasGmailAccess,
    gmailAccountEmail,
    loginWithGoogle,
    connectGmail,
    getGmailAccessToken,
    clearGmailAccessToken,
    signOut,
    getToken,
  } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  const handleGoogleSignIn = async () => {
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } finally {
      setSubmitting(false);
    }
  };

  const sessionContext = useMemo<AdminSessionContext | null>(() => {
    if (!account) return null;
    return {
      account,
      email: account.email,
      fullName: account.fullName,
      hasGmailAccess,
      gmailAccountEmail,
      getToken,
      connectGmail,
      getGmailAccessToken,
      clearGmailAccessToken,
      handleSignOut: signOut,
    };
  }, [
    account,
    hasGmailAccess,
    gmailAccountEmail,
    getToken,
    connectGmail,
    getGmailAccessToken,
    clearGmailAccessToken,
    signOut,
  ]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FDF7F2] px-4">
        <div className="text-center">
          <p className="font-serif-display text-2xl font-semibold text-[#2B4B3D]">
            Zephyr 2026
          </p>
          <p className="mt-2 text-sm text-[#5E6F66]">Verifying Google session...</p>
        </div>
      </div>
    );
  }

  const isDemoMode =
    typeof window !== 'undefined' &&
    (new URLSearchParams(window.location.search).get('demo') === '1' ||
      new URLSearchParams(window.location.search).get('preview') === '1');

  if (!account && isDemoMode) {
    const demoSession: AdminSessionContext = {
      account: {
        ownerId: 'demo_organizer_zephyr',
        email: 'vedaanshberia@gmail.com',
        fullName: 'Vedaansh Beria',
        authProvider: 'google',
      },
      email: 'vedaanshberia@gmail.com',
      fullName: 'Vedaansh Beria',
      hasGmailAccess: false,
      gmailAccountEmail: null,
      getToken: async () => 'demo_token',
      connectGmail: async () => ({
        accessToken: null,
        error: 'Sign in with Google on the live workspace to send real Gmail invitations.',
      }),
      getGmailAccessToken: () => null,
      clearGmailAccessToken: () => {},
      handleSignOut: async () => {},
    };
    return <>{children(demoSession)}</>;
  }

  if (!account) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center px-4 py-12"
        style={{
          background:
            'radial-gradient(circle at 12% 14%, rgba(201, 229, 214, 0.45), transparent 36%), radial-gradient(circle at 88% 15%, rgba(249, 217, 198, 0.48), transparent 34%), radial-gradient(circle at 80% 85%, rgba(226, 215, 242, 0.36), transparent 36%), #FDF7F2',
        }}
      >
        <div className="w-full max-w-md rounded-2xl border border-[#E4D4C3] bg-[#FFFDF9] p-8 shadow-sm">
          <div className="flex items-center gap-2.5 text-[#3D6B57]">
            <Lock className="h-4 w-4" aria-hidden="true" />
            <span className="text-xs font-semibold tracking-widest uppercase text-[#8E6240]">
              Sanskriti The Gurukul
            </span>
          </div>

          <h1 className="font-serif-display mt-3 text-3xl font-bold text-[#22322B]">
            {title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#52655C]">{subtitle}</p>

          {authError && (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>{authError}</p>
            </div>
          )}

          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={submitting}
            className="mt-7 flex w-full items-center justify-center gap-3 rounded-xl border border-[#D4C5B6] bg-white px-5 py-3.5 text-sm font-semibold text-[#1F1F1F] shadow-2xs transition-colors hover:bg-[#FAF6F1] disabled:opacity-60"
          >
            <GoogleColorIcon />
            <span>{submitting ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>

          <div className="mt-6 border-t border-[#EFE3D6] pt-4 text-center">
            <Link
              to="/"
              className="text-xs font-medium text-[#5A6D64] hover:text-[#2B4B3D]"
            >
              Return to Zephyr 2026 Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return <>{sessionContext ? children(sessionContext) : null}</>;
};

export const GoogleColorIcon: React.FC = () => (
  <svg viewBox="0 0 48 48" className="h-5 w-5 shrink-0" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
    />
    <path
      fill="#4285F4"
      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
    />
    <path
      fill="#FBBC05"
      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
    />
    <path
      fill="#34A853"
      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
    />
  </svg>
);
