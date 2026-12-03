import { getApp, getApps, initializeApp } from 'firebase/app';
import {
  doc,
  getDoc,
  getFirestore,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  DEFAULT_EVENT_CONFIG,
  formatDisplayVenue,
  InvitationCardColor,
  normalizeCardColor,
  normalizeInvitationClass,
  normalizeRecipientType,
  RecipientType,
} from './zephyrLogic';

const publicApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
const publicDb = getFirestore(publicApp, firebaseConfig.firestoreDatabaseId);

export interface PublicGatePass {
  passId: string;
  ownerUid: string;
  uniqueCode: string;
  firstName: string;
  lastName: string;
  recipientType: RecipientType;
  studentClass: string;
  cardColor: InvitationCardColor;
  eventDate: string;
  eventTime: string;
  eventVenue: string;
  signOff: string;
  greetingPrefix: string;
  maximumPeople: number;
  admittedCount: number;
  status: 'ACTIVE' | 'REVOKED';
  entryTimestamp: string | null;
}

export interface PublicGatePassLookupResult {
  pass: PublicGatePass;
  totalCount: number;
}

function toNullableIsoString(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) return val;
  return null;
}

function mapPassDoc(id: string, d: Record<string, unknown>, fallbackCode = ''): PublicGatePass {
  return {
    passId: id,
    ownerUid: String(d.ownerUid || ''),
    uniqueCode: String(d.uniqueCode || fallbackCode),
    firstName: String(d.firstName || ''),
    lastName: String(d.lastName || ''),
    recipientType: normalizeRecipientType(String(d.recipientType || 'parent')),
    studentClass: normalizeInvitationClass(String(d.studentClass || '')),
    cardColor: normalizeCardColor(String(d.cardColor || 'green')),
    eventDate: String(d.eventDate || DEFAULT_EVENT_CONFIG.eventDate),
    eventTime: String(d.eventTime || DEFAULT_EVENT_CONFIG.eventTime),
    eventVenue: formatDisplayVenue(String(d.eventVenue || '')),
    signOff: String(d.signOff || DEFAULT_EVENT_CONFIG.signOff),
    greetingPrefix: String(d.greetingPrefix || DEFAULT_EVENT_CONFIG.greetingPrefix),
    maximumPeople: Number(d.maximumPeople || 2),
    admittedCount: Number(d.admittedCount || 0),
    status: d.status === 'REVOKED' ? 'REVOKED' : 'ACTIVE',
    entryTimestamp: toNullableIsoString(d.entryTimestamp),
  };
}

export async function getOwnerGateTotal(ownerUid: string): Promise<number | null> {
  const cleanUid = ownerUid.trim();
  if (!cleanUid) return null;
  try {
    const snap = await getDoc(doc(publicDb, 'gateTotals', cleanUid));
    if (!snap.exists()) return null;
    const raw = snap.data()?.totalPeopleEntered;
    return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  } catch {
    return null;
  }
}

export async function getPublicPassByToken(
  uniqueCode: string,
  token: string
): Promise<PublicGatePassLookupResult | null> {
  const cleanCode = uniqueCode.trim();
  const cleanToken = token.trim();
  if (!cleanCode || !cleanToken) return null;

  const passId = `${cleanCode}__${cleanToken}`;
  const snap = await getDoc(doc(publicDb, 'passes', passId));
  if (!snap.exists()) return null;
  const pass = mapPassDoc(snap.id, snap.data() as Record<string, unknown>, cleanCode);
  const fetchedTotal = await getOwnerGateTotal(pass.ownerUid);
  const totalCount = Math.max(fetchedTotal ?? 0, pass.admittedCount);
  return { pass, totalCount };
}

export async function recordGatePassEntry(
  passId: string,
  peopleEntered: 1 | 2
): Promise<PublicGatePassLookupResult> {
  const passRef = doc(publicDb, 'passes', passId);

  try {
    const result = await runTransaction(publicDb, async (tx) => {
      const passSnap = await tx.get(passRef);
      if (!passSnap.exists()) {
        throw new Error('Invitation pass not found.');
      }
      const passData = passSnap.data() as Record<string, unknown>;
      if (passData.status === 'REVOKED') {
        throw new Error('This invitation has been revoked.');
      }
      const prevCount = Number(passData.admittedCount || 0);
      if (prevCount > 0) {
        throw new Error('This QR code is already scanned.');
      }
      const ownerUid = String(passData.ownerUid || '').trim();

      let nextTotal: number = peopleEntered;
      if (ownerUid) {
        const totalRef = doc(publicDb, 'gateTotals', ownerUid);
        const totalSnap = await tx.get(totalRef);
        if (totalSnap.exists()) {
          const existingTotal = Number(totalSnap.data()?.totalPeopleEntered || 0);
          nextTotal = Math.max(peopleEntered, existingTotal + peopleEntered);
          tx.update(totalRef, {
            totalPeopleEntered: nextTotal,
            updatedAt: serverTimestamp(),
          });
        } else {
          nextTotal = peopleEntered;
          tx.set(totalRef, {
            ownerUid,
            totalPeopleEntered: nextTotal,
            updatedAt: serverTimestamp(),
          });
        }
      }

      tx.update(passRef, {
        admittedCount: peopleEntered,
        entryTimestamp: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      return { nextTotal };
    });

    const updatedSnap = await getDoc(passRef);
    const d = (updatedSnap.data() || {}) as Record<string, unknown>;
    const mapped = mapPassDoc(updatedSnap.id, d);
    return {
      pass: {
        ...mapped,
        admittedCount: Number(d.admittedCount || peopleEntered),
        entryTimestamp: mapped.entryTimestamp || new Date().toISOString(),
      },
      totalCount: result.nextTotal,
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    const lower = errMsg.toLowerCase();
    if (
      lower.includes('not found') ||
      lower.includes('already scanned') ||
      lower.includes('revoked')
    ) {
      throw err;
    }

    const latestSnap = await getDoc(passRef).catch(() => null);
    if (latestSnap?.exists()) {
      const latestData = latestSnap.data() as Record<string, unknown>;
      if (Number(latestData.admittedCount || 0) > 0) {
        throw new Error('This QR code is already scanned.');
      }
    }

    await updateDoc(passRef, {
      admittedCount: peopleEntered,
      entryTimestamp: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(passRef);
    const d = (updatedSnap.data() || {}) as Record<string, unknown>;
    const mapped = mapPassDoc(updatedSnap.id, d);
    const fetchedTotal = await getOwnerGateTotal(mapped.ownerUid);
    return {
      pass: {
        ...mapped,
        admittedCount: Number(d.admittedCount || peopleEntered),
        entryTimestamp: mapped.entryTimestamp || new Date().toISOString(),
      },
      totalCount: Math.max(fetchedTotal ?? 0, Number(d.admittedCount || peopleEntered)),
    };
  }
}
