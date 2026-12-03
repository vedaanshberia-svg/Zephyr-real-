import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  reauthenticateWithPopup,
  signInWithPopup,
  signOut as firebaseSignOut,
  User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import { auth, GMAIL_SEND_SCOPE, googleAuthProvider } from '../lib/firebase';
import { syncUserAndConfig } from '../lib/firestoreDb';
import { parseGoogleTokenInfoResponse } from '../lib/zephyrLogic';

export interface AdminAccountInfo {
  ownerId: string;
  email: string;
  fullName: string;
  authProvider: 'google';
}

export interface GmailAuthorizeResult {
  accessToken: string | null;
  email?: string | null;
  error?: string;
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string; hint?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            hint?: string;
            callback: (response: GoogleTokenResponse) => void;
            error_callback?: (error: { type?: string; message?: string }) => void;
          }) => GoogleTokenClient;
        };
      };
    };
  }
}

interface AuthContextValue {
  loading: boolean;
  account: AdminAccountInfo | null;
  authError: string;
  hasGmailAccess: boolean;
  gmailAccountEmail: string | null;
  clearAuthError: () => void;
  loginWithGoogle: () => Promise<boolean>;
  connectGmail: (options?: { selectAccount?: boolean }) => Promise<GmailAuthorizeResult>;
  getGmailAccessToken: () => string | null;
  clearGmailAccessToken: () => void;
  signOut: () => Promise<void>;
  getToken: () => Promise<string>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// Cache the Google Workspace OAuth access token strictly in memory (never localStorage/sessionStorage).
let cachedGmailAccessToken: string | null = null;
let cachedGmailTokenExpiresAt = 0;

async function verifyGmailAccessToken(
  accessToken: string
): Promise<{ ok: true; email: string | null; expiresInSeconds: number } | { ok: false; error: string }> {
  try {
    const res = await fetch(
      `https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=${encodeURIComponent(accessToken)}`
    );
    if (res.status === 400 || res.status === 401) {
      return {
        ok: false,
        error: 'Google returned an invalid or expired Gmail authorization token.',
      };
    }
    if (!res.ok) {
      return { ok: true, email: null, expiresInSeconds: 3000 };
    }
    const payload = (await res.json()) as { scope?: string; email?: string; expires_in?: string | number };
    const parsed = parseGoogleTokenInfoResponse(payload, GMAIL_SEND_SCOPE);
    if (!parsed.hasRequiredScope) {
      return {
        ok: false,
        error:
          'Gmail send permission was not checked in the Google popup. Please tick "Send email on your behalf" and try again.',
      };
    }
    return {
      ok: true,
      email: parsed.email,
      expiresInSeconds: parsed.expiresInSeconds,
    };
  } catch {
    return { ok: true, email: null, expiresInSeconds: 3000 };
  }
}

function formatReadableAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code;
  switch (code) {
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before finishing. Please try again.';
    case 'auth/cancelled-popup-request':
      return 'Another sign-in window was already open. Please click Sign in with Google again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
    case 'auth/unauthorized-domain':
      return 'This preview domain is not yet authorized in Firebase Authentication.';
    case 'auth/operation-not-allowed':
      return 'Google Sign-In is not enabled in Firebase Authentication yet.';
    case 'auth/network-request-failed':
      return 'Network error while signing in with Google. Please check your connection and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email using a different sign-in method.';
    default:
      break;
  }

  if (err instanceof Error) {
    try {
      const parsed = JSON.parse(err.message);
      if (parsed && typeof parsed.error === 'string') {
        return parsed.error;
      }
    } catch {
      // plain error message
    }
    return err.message;
  }
  return 'Google sign-in could not be completed.';
}

function loadGisScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.google?.accounts?.oauth2?.initTokenClient) return Promise.resolve(true);

  return new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      const started = Date.now();
      const poll = () => {
        if (window.google?.accounts?.oauth2?.initTokenClient) {
          resolve(true);
          return;
        }
        if (Date.now() - started > 4000) {
          resolve(false);
          return;
        }
        window.setTimeout(poll, 80);
      };
      poll();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(Boolean(window.google?.accounts?.oauth2?.initTokenClient));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

function requestGisGmailToken(
  clientId: string,
  options?: { loginHint?: string; selectAccount?: boolean }
): Promise<GmailAuthorizeResult> {
  const loginHint = options?.loginHint;
  const selectAccount = Boolean(options?.selectAccount);
  return new Promise((resolve) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2?.initTokenClient) {
      resolve({
        accessToken: null,
        error: 'Google Identity Services could not be initialized.',
      });
      return;
    }

    let settled = false;
    const finish = (result: GmailAuthorizeResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };

    try {
      const client = oauth2.initTokenClient({
        client_id: clientId,
        scope: `${GMAIL_SEND_SCOPE} openid email profile`,
        hint: !selectAccount && loginHint ? loginHint : undefined,
        callback: (response) => {
          if (response.access_token) {
            finish({ accessToken: response.access_token });
            return;
          }
          finish({
            accessToken: null,
            error:
              response.error_description ||
              response.error ||
              'Google did not return a Gmail send access token.',
          });
        },
        error_callback: (err) => {
          const reason =
            err?.type === 'popup_closed'
              ? 'Google authorization popup was closed before granting Gmail send access.'
              : err?.type === 'popup_failed_to_open'
              ? 'Popup was blocked by your browser. Please allow popups for this site and try again.'
              : err?.message || 'Google authorization could not be completed.';
          finish({ accessToken: null, error: reason });
        },
      });

      client.requestAccessToken({
        prompt: selectAccount ? 'select_account consent' : 'consent',
        hint: !selectAccount && loginHint ? loginHint : undefined,
      });
    } catch (err: unknown) {
      finish({
        accessToken: null,
        error: err instanceof Error ? err.message : 'Unable to start Google authorization.',
      });
    }
  });
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [account, setAccount] = useState<AdminAccountInfo | null>(null);
  const [authError, setAuthError] = useState('');
  const [hasGmailAccess, setHasGmailAccess] = useState(false);
  const [gmailAccountEmail, setGmailAccountEmail] = useState<string | null>(null);

  const syncFirebaseUser = useCallback(async (firebaseUser: User): Promise<boolean> => {
    const email = (firebaseUser.email || '').trim().toLowerCase();
    const fullName = (firebaseUser.displayName || email || 'Organizer').trim();
    try {
      await syncUserAndConfig(firebaseUser);
      setAccount({
        ownerId: firebaseUser.uid,
        email: email || `${firebaseUser.uid}@google.user`,
        fullName,
        authProvider: 'google',
      });
      setAuthError('');
      return true;
    } catch (err: unknown) {
      const readable = formatReadableAuthError(err);
      setAuthError(readable);
      setAccount(null);
      return false;
    }
  }, []);

  const lastSyncedUserKeyRef = React.useRef<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser) {
        const nextKey = `${firebaseUser.uid}::${(firebaseUser.email || '').toLowerCase()}`;
        if (lastSyncedUserKeyRef.current && lastSyncedUserKeyRef.current !== nextKey) {
          cachedGmailAccessToken = null;
          cachedGmailTokenExpiresAt = 0;
          setHasGmailAccess(false);
          setGmailAccountEmail(null);
        }
        lastSyncedUserKeyRef.current = nextKey;
        await syncFirebaseUser(firebaseUser);
      } else {
        lastSyncedUserKeyRef.current = null;
        cachedGmailAccessToken = null;
        cachedGmailTokenExpiresAt = 0;
        setHasGmailAccess(false);
        setGmailAccountEmail(null);
        setAccount(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, [syncFirebaseUser]);

  const clearAuthError = useCallback(() => {
    setAuthError('');
  }, []);

  const loginWithGoogle = useCallback(async (): Promise<boolean> => {
    setAuthError('');
    try {
      const cred = await signInWithPopup(auth, googleAuthProvider);
      return await syncFirebaseUser(cred.user);
    } catch (err: unknown) {
      setAuthError(formatReadableAuthError(err));
      return false;
    }
  }, [syncFirebaseUser]);

  const connectGmail = useCallback(
    async (options?: { selectAccount?: boolean }): Promise<GmailAuthorizeResult> => {
      setAuthError('');
      const selectAccount = Boolean(options?.selectAccount);
      const oauthClientId = (firebaseConfig.oAuthClientId || '').trim();
      const loginHint = selectAccount
        ? undefined
        : auth.currentUser?.email || account?.email || undefined;

      // Primary path: Firebase Auth popup with dedicated gmail.send provider
      let firebaseFailureReason = '';
      try {
        const gmailProvider = new GoogleAuthProvider();
        gmailProvider.addScope(GMAIL_SEND_SCOPE);
        gmailProvider.setCustomParameters({
          prompt: selectAccount ? 'select_account consent' : 'consent',
          ...(loginHint ? { login_hint: loginHint } : {}),
        });

        let cred;
        if (auth.currentUser && !selectAccount) {
          try {
            cred = await reauthenticateWithPopup(auth.currentUser, gmailProvider);
          } catch (reauthErr: unknown) {
            const code = (reauthErr as { code?: string })?.code;
            if (
              code === 'auth/popup-closed-by-user' ||
              code === 'auth/cancelled-popup-request'
            ) {
              throw reauthErr;
            }
            cred = await signInWithPopup(auth, gmailProvider);
          }
        } else {
          cred = await signInWithPopup(auth, gmailProvider);
        }

        const oauthCred = GoogleAuthProvider.credentialFromResult(cred);
        if (oauthCred?.accessToken) {
          const verified = await verifyGmailAccessToken(oauthCred.accessToken);
          if (verified.ok) {
            const resolvedEmail =
              (verified.email || cred.user.email || loginHint || '').trim().toLowerCase() || null;
            cachedGmailAccessToken = oauthCred.accessToken;
            cachedGmailTokenExpiresAt = Date.now() + verified.expiresInSeconds * 1000;
            setHasGmailAccess(true);
            setGmailAccountEmail(resolvedEmail);
            await syncFirebaseUser(cred.user);
            return { accessToken: cachedGmailAccessToken, email: resolvedEmail };
          }
          firebaseFailureReason = verified.error;
        } else {
          firebaseFailureReason =
            'Google sign-in succeeded, but Gmail send permission was not returned.';
        }
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
          return { accessToken: null, error: formatReadableAuthError(err) };
        }
        firebaseFailureReason = formatReadableAuthError(err);
      }

      // Secondary fallback: Google Identity Services token client (works across any Google account)
      if (oauthClientId) {
        const loaded = await loadGisScript();
        if (loaded) {
          const gisResult = await requestGisGmailToken(oauthClientId, {
            loginHint,
            selectAccount,
          });
          if (gisResult.accessToken) {
            const verified = await verifyGmailAccessToken(gisResult.accessToken);
            if (verified.ok) {
              const resolvedEmail =
                (verified.email || loginHint || account?.email || '').trim().toLowerCase() || null;
              cachedGmailAccessToken = gisResult.accessToken;
              cachedGmailTokenExpiresAt = Date.now() + verified.expiresInSeconds * 1000;
              setHasGmailAccess(true);
              setGmailAccountEmail(resolvedEmail);
              return { accessToken: cachedGmailAccessToken, email: resolvedEmail };
            }
            return { accessToken: null, error: verified.error };
          }
          return {
            accessToken: null,
            error: gisResult.error || firebaseFailureReason || 'Gmail send permission was not granted.',
          };
        }
      }

      return {
        accessToken: null,
        error:
          firebaseFailureReason ||
          'Gmail send authorization was not granted. Please allow popups and check the Gmail send permission box.',
      };
    },
    [account?.email, syncFirebaseUser]
  );

  const getGmailAccessToken = useCallback((): string | null => {
    if (!cachedGmailAccessToken) return null;
    if (cachedGmailTokenExpiresAt && Date.now() >= cachedGmailTokenExpiresAt - 30_000) {
      cachedGmailAccessToken = null;
      cachedGmailTokenExpiresAt = 0;
      setHasGmailAccess(false);
      return null;
    }
    return cachedGmailAccessToken;
  }, []);

  const clearGmailAccessToken = useCallback(() => {
    cachedGmailAccessToken = null;
    cachedGmailTokenExpiresAt = 0;
    setHasGmailAccess(false);
    setGmailAccountEmail(null);
  }, []);

  const signOut = useCallback(async () => {
    cachedGmailAccessToken = null;
    cachedGmailTokenExpiresAt = 0;
    setHasGmailAccess(false);
    setGmailAccountEmail(null);
    setAccount(null);
    setAuthError('');
    if (auth.currentUser) {
      await firebaseSignOut(auth).catch(() => {});
    }
  }, []);

  const getToken = useCallback(async (): Promise<string> => {
    if (auth.currentUser) {
      return auth.currentUser.getIdToken();
    }
    throw new Error('Not signed in.');
  }, []);

  return (
    <AuthContext.Provider
      value={{
        loading,
        account,
        authError,
        hasGmailAccess,
        gmailAccountEmail,
        clearAuthError,
        loginWithGoogle,
        connectGmail,
        getGmailAccessToken,
        clearGmailAccessToken,
        signOut,
        getToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside an AuthProvider');
  }
  return ctx;
}
