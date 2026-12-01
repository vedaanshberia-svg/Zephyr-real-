import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { adminAccounts } from '../db/schema.ts';
import { getServerMasterKey, verifyAdminSession } from '../lib/serverCrypto.ts';

export interface AuthenticatedAdminAccount {
  ownerId: string;
  email: string;
  fullName: string;
  authProvider: 'password' | 'google';
  hasPassword: boolean;
}

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  adminAccount?: AuthenticatedAdminAccount;
}

export async function verifyAdminBearerToken(
  token: string
): Promise<AuthenticatedAdminAccount | null> {
  const cleanToken = token.trim();
  if (!cleanToken) return null;

  // 1. Check signed email/password account session token
  try {
    const masterKey = await getServerMasterKey();
    const session = verifyAdminSession(cleanToken, masterKey);
    if (session) {
      const found = await db
        .select()
        .from(adminAccounts)
        .where(eq(adminAccounts.ownerId, session.ownerId))
        .limit(1);
      if (found[0]) {
        return {
          ownerId: found[0].ownerId,
          email: found[0].email,
          fullName: found[0].fullName,
          authProvider: 'password',
          hasPassword: Boolean(found[0].passwordHash),
        };
      }
      return null;
    }
  } catch {
    // fall through to Firebase check
  }

  // 2. Check Firebase ID token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(cleanToken);
    const email = (decoded.email ?? '').trim().toLowerCase();
    if (!email) return null;
    const fullName = decoded.name || email || 'Administrator';

    const existing = await db
      .select()
      .from(adminAccounts)
      .where(sql`LOWER(${adminAccounts.email}) = LOWER(${email})`)
      .limit(1);

    if (existing[0]) {
      return {
        ownerId: existing[0].ownerId,
        email: existing[0].email,
        fullName: existing[0].fullName,
        authProvider: existing[0].authProvider === 'password' ? 'password' : 'google',
        hasPassword: Boolean(existing[0].passwordHash),
      };
    }

    const ownerId = `fb:${decoded.uid}`;
    const inserted = await db
      .insert(adminAccounts)
      .values({
        ownerId,
        email,
        fullName,
        authProvider: 'google',
      })
      .onConflictDoUpdate({
        target: adminAccounts.email,
        set: { fullName },
      })
      .returning();

    const row = inserted[0];
    return {
      ownerId: row.ownerId,
      email: row.email,
      fullName: row.fullName,
      authProvider: 'google',
      hasPassword: Boolean(row.passwordHash),
    };
  } catch {
    return null;
  }
}

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token.' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty authentication token.' });
  }

  try {
    const account = await verifyAdminBearerToken(token);
    if (!account) {
      return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
    }
    req.adminAccount = account;
    return next();
  } catch (error) {
    console.error('Admin auth verification failed:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
  }
};
