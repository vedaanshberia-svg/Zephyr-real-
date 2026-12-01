import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { systemSecrets } from '../db/schema.ts';

let cachedKey: Buffer | null = null;
let keyInitPromise: Promise<Buffer> | null = null;

export async function getServerMasterKey(): Promise<Buffer> {
  if (cachedKey) return cachedKey;

  const envSecret = process.env.TOKEN_ENCRYPTION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    cachedKey = crypto.createHash('sha256').update(envSecret).digest();
    return cachedKey;
  }

  if (!keyInitPromise) {
    keyInitPromise = (async () => {
      try {
        const existing = await db
          .select()
          .from(systemSecrets)
          .where(eq(systemSecrets.key, 'master_token_key'))
          .limit(1);

        if (existing[0]?.value) {
          cachedKey = Buffer.from(existing[0].value, 'hex');
          return cachedKey;
        }

        const generated = crypto.randomBytes(32);
        await db
          .insert(systemSecrets)
          .values({
            key: 'master_token_key',
            value: generated.toString('hex'),
          })
          .onConflictDoNothing();

        const reread = await db
          .select()
          .from(systemSecrets)
          .where(eq(systemSecrets.key, 'master_token_key'))
          .limit(1);

        cachedKey = reread[0]?.value
          ? Buffer.from(reread[0].value, 'hex')
          : generated;
        return cachedKey;
      } catch (err) {
        keyInitPromise = null;
        throw new Error('Failed to load server cryptographic key.', { cause: err });
      }
    })();
  }

  return keyInitPromise;
}

export function generateQrToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function timingSafeEqualStr(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function encryptQrToken(token: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function decryptQrToken(payload: string, key: Buffer): string {
  const parts = payload.split('.');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted token.');
  }
  const [ivB64, tagB64, dataB64] = parts;
  const iv = Buffer.from(ivB64, 'base64url');
  const tag = Buffer.from(tagB64, 'base64url');
  const data = Buffer.from(dataB64, 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

export interface StaffSessionPayload {
  typ?: 'staff';
  staffId: string;
  uniqueCode: string;
  exp: number;
}

export function signStaffSession(payload: StaffSessionPayload, key: Buffer): string {
  const body = Buffer.from(JSON.stringify({ ...payload, typ: 'staff' }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', key).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyStaffSession(token: string, key: Buffer): StaffSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', key).update(body).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as StaffSessionPayload;
    if (!parsed || typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    if (parsed.typ && parsed.typ !== 'staff') return null;
    if (!parsed.staffId || !parsed.uniqueCode) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export interface AdminSessionPayload {
  typ: 'admin';
  ownerId: string;
  email: string;
  fullName: string;
  exp: number;
}

export function signAdminSession(payload: Omit<AdminSessionPayload, 'typ'>, key: Buffer): string {
  const body = Buffer.from(JSON.stringify({ ...payload, typ: 'admin' }), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', key).update(body).digest('base64url');
  return `${body}.${sig}`;
}

export function verifyAdminSession(token: string, key: Buffer): AdminSessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', key).update(body).digest('base64url');
  if (!timingSafeEqualStr(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as AdminSessionPayload;
    if (!parsed || parsed.typ !== 'admin' || !parsed.ownerId || !parsed.email) {
      return null;
    }
    if (typeof parsed.exp !== 'number' || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
