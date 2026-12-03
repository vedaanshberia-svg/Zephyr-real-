import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import {
  buildInvitationCodeForRecipient,
  DateColorSlotSchedule,
  DEFAULT_DATE_COLOR_SLOTS,
  DEFAULT_EVENT_CONFIG,
  EventConfigData,
  formatDisplayVenue,
  getAdmissionState,
  InvitationCardColor,
  isValidEmailAddress,
  mergeDateColorSlots,
  normalizeCardColor,
  normalizeGuestEmail,
  normalizeInvitationClass,
  normalizePublicOrigin,
  normalizeRecipientType,
  QrLinkMode,
  RealtimeAttendanceRecord,
  RecipientType,
  resolveInvitationQrTarget,
  serializeDateColorSlots,
} from './zephyrLogic';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export interface InvitationRecord {
  id: string;
  passId: string;
  passToken: string;
  uniqueCode: string;
  firstName: string;
  lastName: string;
  guestEmail: string;
  recipientType: RecipientType;
  qrMode: QrLinkMode;
  studentClass: string;
  cardColor: InvitationCardColor;
  eventDate: string;
  eventTime: string;
  eventVenue: string;
  maximumPeople: number;
  admittedCount: number;
  status: 'ACTIVE' | 'REVOKED';
  emailedAt: string | null;
  createdAt: string;
  checkinUrl: string;
  statusLabel: string;
}

export interface PublicGatePass {
  passId: string;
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

export interface BulkGuestInput {
  firstName: string;
  lastName: string;
  email?: string;
  studentClass?: string;
}

const TOKEN_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789_-';

function generatePassToken(length = 24): string {
  const bytes = new Uint8Array(length * 2);
  globalThis.crypto.getRandomValues(bytes);
  let out = '';
  let i = 0;
  while (out.length < length) {
    if (i >= bytes.length) {
      globalThis.crypto.getRandomValues(bytes);
      i = 0;
    }
    const b = bytes[i++];
    const maxValid = Math.floor(256 / TOKEN_ALPHABET.length) * TOKEN_ALPHABET.length;
    if (b < maxValid) {
      out += TOKEN_ALPHABET[b % TOKEN_ALPHABET.length];
    }
  }
  return out;
}

function generateId(prefix = 'inv'): string {
  const cleanUuid =
    typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}_${generatePassToken(12)}`;
  return `${prefix}_${cleanUuid}`;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.trim()) return val;
  return new Date().toISOString();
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

function capCodeLength(code: string, maxLen = 72): string {
  if (code.length <= maxLen) return code;
  const suffixStart = code.lastIndexOf('_');
  if (suffixStart > 0) {
    const suffix = code.slice(suffixStart);
    const prefix = code.slice(0, maxLen - suffix.length).replace(/_+$/g, '');
    return `${prefix}${suffix}`;
  }
  return code.slice(0, maxLen);
}

function buildEffectivePublicOrigin(browserOrigin?: string, customBaseUrl?: string): string {
  const cleanCustom = (customBaseUrl || '').trim();
  if (cleanCustom) {
    return normalizePublicOrigin(cleanCustom);
  }
  const origin = (browserOrigin || (typeof window !== 'undefined' ? window.location.origin : '')).trim();
  if (!origin) return '';
  return normalizePublicOrigin(origin);
}

export async function syncUserAndConfig(firebaseUser: User): Promise<EventConfigData> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email || '').trim().toLowerCase();
  const fullName = (firebaseUser.displayName || email || 'Organizer').trim().slice(0, 160);

  const userPath = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const existingUser = await getDoc(userRef);
    if (!existingUser.exists()) {
      await setDoc(userRef, {
        uid,
        email: email || `${uid}@google.user`,
        fullName,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        email: email || existingUser.data()?.email || `${uid}@google.user`,
        fullName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userPath);
  }

  const configPath = `accountConfigs/${uid}`;
  try {
    const cfgRef = doc(db, 'accountConfigs', uid);
    const existingCfg = await getDoc(cfgRef);
    if (!existingCfg.exists()) {
      const initial: Record<string, unknown> = {
        ownerUid: uid,
        greetingPrefix: DEFAULT_EVENT_CONFIG.greetingPrefix,
        festivalTagline: DEFAULT_EVENT_CONFIG.festivalTagline,
        eventDate: DEFAULT_EVENT_CONFIG.eventDate,
        eventTime: DEFAULT_EVENT_CONFIG.eventTime,
        eventVenue: '',
        noteOne: DEFAULT_EVENT_CONFIG.noteOne,
        noteTwo: DEFAULT_EVENT_CONFIG.noteTwo,
        signOff: DEFAULT_EVENT_CONFIG.signOff,
        checkinBaseUrlOverride: '',
        selectedClasses: '',
        defaultCardColor: 'green',
        dateColorSlotsJson: serializeDateColorSlots(DEFAULT_DATE_COLOR_SLOTS),
        updatedAt: serverTimestamp(),
      };
      await setDoc(cfgRef, initial);
      void syncOwnerGateTotal(uid).catch(() => {});
      return {
        ...DEFAULT_EVENT_CONFIG,
        dateColorSlots: mergeDateColorSlots(DEFAULT_DATE_COLOR_SLOTS),
      };
    }
    void syncOwnerGateTotal(uid).catch(() => {});
    const data = existingCfg.data() || {};
    return {
      greetingPrefix: String(data.greetingPrefix || DEFAULT_EVENT_CONFIG.greetingPrefix),
      festivalTagline: String(data.festivalTagline || DEFAULT_EVENT_CONFIG.festivalTagline),
      eventDate: String(data.eventDate || DEFAULT_EVENT_CONFIG.eventDate),
      eventTime: String(data.eventTime || DEFAULT_EVENT_CONFIG.eventTime),
      eventVenue: formatDisplayVenue(String(data.eventVenue || '')),
      noteOne: String(data.noteOne || ''),
      noteTwo: String(data.noteTwo || ''),
      signOff: String(data.signOff || DEFAULT_EVENT_CONFIG.signOff),
      selectedClasses: normalizeInvitationClass(String(data.selectedClasses || '')),
      defaultCardColor: normalizeCardColor(String(data.defaultCardColor || 'green')),
      dateColorSlots: mergeDateColorSlots(
        typeof data.dateColorSlotsJson === 'string' ? data.dateColorSlotsJson : null
      ),
      setupCompleted: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, configPath);
  }
}

export async function syncOwnerGateTotal(uid: string, exactTotal?: number): Promise<void> {
  let total = exactTotal;
  if (total === undefined) {
    const snap = await getDocs(query(collection(db, 'passes'), where('ownerUid', '==', uid)));
    total = snap.docs.reduce((sum, d) => sum + Number(d.data()?.admittedCount || 0), 0);
  }
  const safeTotal = Math.max(0, Math.round(total));
  await setDoc(doc(db, 'gateTotals', uid), {
    ownerUid: uid,
    totalPeopleEntered: safeTotal,
    updatedAt: serverTimestamp(),
  });
}

export async function getOwnerEventConfig(uid: string): Promise<EventConfigData> {
  const path = `accountConfigs/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'accountConfigs', uid));
    if (!snap.exists()) {
      return {
        ...DEFAULT_EVENT_CONFIG,
        dateColorSlots: mergeDateColorSlots(DEFAULT_DATE_COLOR_SLOTS),
      };
    }
    const data = snap.data() || {};
    return {
      greetingPrefix: String(data.greetingPrefix || DEFAULT_EVENT_CONFIG.greetingPrefix),
      festivalTagline: String(data.festivalTagline || DEFAULT_EVENT_CONFIG.festivalTagline),
      eventDate: String(data.eventDate || DEFAULT_EVENT_CONFIG.eventDate),
      eventTime: String(data.eventTime || DEFAULT_EVENT_CONFIG.eventTime),
      eventVenue: formatDisplayVenue(String(data.eventVenue || '')),
      noteOne: String(data.noteOne || ''),
      noteTwo: String(data.noteTwo || ''),
      signOff: String(data.signOff || DEFAULT_EVENT_CONFIG.signOff),
      selectedClasses: normalizeInvitationClass(String(data.selectedClasses || '')),
      defaultCardColor: normalizeCardColor(String(data.defaultCardColor || 'green')),
      dateColorSlots: mergeDateColorSlots(
        typeof data.dateColorSlotsJson === 'string' ? data.dateColorSlotsJson : null
      ),
      setupCompleted: true,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function getOwnerCheckinBaseUrl(uid: string): Promise<string> {
  const path = `accountConfigs/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'accountConfigs', uid));
    if (!snap.exists()) return '';
    return String(snap.data()?.checkinBaseUrlOverride || '').trim();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function updateOwnerCheckinBaseUrl(uid: string, rawUrl: string): Promise<string> {
  const path = `accountConfigs/${uid}`;
  const trimmed = rawUrl.trim();
  const normalized = trimmed ? normalizePublicOrigin(trimmed).slice(0, 300) : '';
  try {
    await updateDoc(doc(db, 'accountConfigs', uid), {
      checkinBaseUrlOverride: normalized,
      updatedAt: serverTimestamp(),
    });
    return normalized;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateOwnerScheduleDefaults(
  uid: string,
  eventDate: string,
  eventTime: string,
  selectedClasses?: string,
  defaultCardColor?: InvitationCardColor,
  dateColorSlots?: DateColorSlotSchedule
): Promise<void> {
  const path = `accountConfigs/${uid}`;
  try {
    await updateDoc(doc(db, 'accountConfigs', uid), {
      eventDate: eventDate.trim() || DEFAULT_EVENT_CONFIG.eventDate,
      eventTime: eventTime.trim() || DEFAULT_EVENT_CONFIG.eventTime,
      eventVenue: '',
      ...(selectedClasses !== undefined
        ? { selectedClasses: normalizeInvitationClass(selectedClasses) }
        : {}),
      ...(defaultCardColor !== undefined
        ? { defaultCardColor: normalizeCardColor(defaultCardColor) }
        : {}),
      ...(dateColorSlots !== undefined
        ? { dateColorSlotsJson: serializeDateColorSlots(dateColorSlots) }
        : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateOwnerDateColorSlots(
  uid: string,
  dateColorSlots: DateColorSlotSchedule
): Promise<void> {
  const path = `accountConfigs/${uid}`;
  try {
    await updateDoc(doc(db, 'accountConfigs', uid), {
      dateColorSlotsJson: serializeDateColorSlots(dateColorSlots),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function listOwnerInvitations(
  uid: string,
  browserOrigin?: string,
  customCheckinBaseUrl?: string
): Promise<InvitationRecord[]> {
  const baseOrigin = buildEffectivePublicOrigin(browserOrigin, customCheckinBaseUrl);
  let invSnap;
  let passSnap;
  try {
    [invSnap, passSnap] = await Promise.all([
      getDocs(query(collection(db, 'invitations'), where('ownerUid', '==', uid))),
      getDocs(query(collection(db, 'passes'), where('ownerUid', '==', uid))),
    ]);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'invitations');
  }

  const passById = new Map<string, Record<string, unknown>>();
  for (const p of passSnap.docs) {
    passById.set(p.id, p.data());
  }

  const items: InvitationRecord[] = invSnap.docs.map((d) => {
    const data = d.data();
    const passId = String(data.passId || '');
    const passData = passById.get(passId) || {};
    const maximumPeople = Number(data.maximumPeople || 2);
    const admittedCount = Number(passData.admittedCount || 0);
    const status = data.status === 'REVOKED' ? 'REVOKED' : 'ACTIVE';
    const qrMode: QrLinkMode = 'checkin';
    const guestEmail = String(data.guestEmail || '');
    const uniqueCode = String(data.uniqueCode || '');
    const passToken = String(data.passToken || '');

    const checkinUrl = resolveInvitationQrTarget({
      qrMode: 'checkin',
      guestEmail,
      checkinBaseUrl: baseOrigin,
      uniqueCode,
      rawToken: passToken,
    });
    const admission = getAdmissionState(maximumPeople, admittedCount, status);

    return {
      id: d.id,
      passId,
      passToken,
      uniqueCode,
      firstName: String(data.firstName || ''),
      lastName: String(data.lastName || ''),
      guestEmail,
      recipientType: normalizeRecipientType(String(data.recipientType || 'parent')),
      qrMode,
      studentClass: normalizeInvitationClass(String(data.studentClass || '')),
      cardColor: normalizeCardColor(String(data.cardColor || 'green')),
      eventDate: String(data.eventDate || DEFAULT_EVENT_CONFIG.eventDate),
      eventTime: String(data.eventTime || DEFAULT_EVENT_CONFIG.eventTime),
      eventVenue: formatDisplayVenue(String(data.eventVenue || '')),
      maximumPeople,
      admittedCount,
      status,
      emailedAt: toNullableIsoString(data.emailedAt),
      createdAt: toIsoString(data.createdAt),
      checkinUrl,
      statusLabel: admission.statusLabel,
    };
  });

  items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return items;
}

export async function createSingleInvitation(params: {
  uid: string;
  firstName: string;
  lastName: string;
  guestEmail: string;
  recipientType: RecipientType;
  qrMode: QrLinkMode;
  studentClass?: string;
  defaultClasses?: string;
  cardColor?: InvitationCardColor;
  eventDate: string;
  eventTime: string;
  eventConfig: EventConfigData;
  existingInvitations: InvitationRecord[];
  allowDuplicateName: boolean;
  browserOrigin?: string;
  customCheckinBaseUrl?: string;
}): Promise<
  | { ok: true; invitation: InvitationRecord }
  | { ok: false; isDuplicate?: boolean; error: string }
> {
  const {
    uid,
    recipientType,
    eventDate,
    eventTime,
    eventConfig,
    existingInvitations,
    allowDuplicateName,
    browserOrigin,
    customCheckinBaseUrl,
  } = params;

  const cleanType = normalizeRecipientType(recipientType);
  const cleanFirst = params.firstName.trim().replace(/\s+/g, ' ') || (cleanType === 'general' ? 'Guest' : '');
  const cleanLast = params.lastName.trim().replace(/\s+/g, ' ');
  const rawEmail = params.guestEmail.trim();
  const cleanEmail = rawEmail && isValidEmailAddress(rawEmail) ? normalizeGuestEmail(rawEmail) : '';
  const cleanDate = eventDate.trim() || eventConfig.eventDate || DEFAULT_EVENT_CONFIG.eventDate;
  const cleanTime = eventTime.trim() || eventConfig.eventTime || DEFAULT_EVENT_CONFIG.eventTime;
  const cleanClass = normalizeInvitationClass(
    params.studentClass ?? params.defaultClasses ?? eventConfig.selectedClasses ?? ''
  );
  const cleanDefaultClasses = normalizeInvitationClass(
    params.defaultClasses ?? eventConfig.selectedClasses ?? ''
  );
  const cleanColor = normalizeCardColor(params.cardColor ?? eventConfig.defaultCardColor ?? 'green');
  const effectiveQrMode: QrLinkMode = 'checkin';

  if (!cleanFirst) {
    return { ok: false, error: 'Student or guest name is required.' };
  }
  if (rawEmail && !cleanEmail) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }

  if (!allowDuplicateName && cleanType !== 'general') {
    const dup = existingInvitations.find(
      (inv) =>
        inv.status === 'ACTIVE' &&
        inv.firstName.toLowerCase() === cleanFirst.toLowerCase() &&
        inv.lastName.toLowerCase() === cleanLast.toLowerCase() &&
        inv.eventDate.toLowerCase() === cleanDate.toLowerCase()
    );
    if (dup) {
      return {
        ok: false,
        isDuplicate: true,
        error: `An active invitation already exists for ${cleanFirst} ${cleanLast} on ${cleanDate} (${dup.uniqueCode}).`,
      };
    }
  }

  const uniqueCode = capCodeLength(
    buildInvitationCodeForRecipient(cleanType, cleanFirst, cleanLast)
  );
  const passToken = generatePassToken(24);
  const passId = `${uniqueCode}__${passToken}`;
  const invitationId = generateId('inv');
  const baseOrigin = buildEffectivePublicOrigin(browserOrigin, customCheckinBaseUrl);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'invitations', invitationId), {
      ownerUid: uid,
      passId,
      passToken,
      uniqueCode,
      firstName: cleanFirst.slice(0, 100),
      lastName: cleanLast.slice(0, 100),
      guestEmail: cleanEmail.slice(0, 200),
      recipientType: cleanType,
      qrMode: effectiveQrMode,
      studentClass: cleanClass,
      cardColor: cleanColor,
      eventDate: cleanDate.slice(0, 120),
      eventTime: cleanTime.slice(0, 120),
      eventVenue: '',
      maximumPeople: 2,
      status: 'ACTIVE',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'passes', passId), {
      ownerUid: uid,
      invitationId,
      uniqueCode,
      firstName: cleanFirst.slice(0, 100),
      lastName: cleanLast.slice(0, 100),
      recipientType: cleanType,
      studentClass: cleanClass,
      cardColor: cleanColor,
      eventDate: cleanDate.slice(0, 120),
      eventTime: cleanTime.slice(0, 120),
      eventVenue: '',
      signOff: (eventConfig.signOff || DEFAULT_EVENT_CONFIG.signOff).slice(0, 120),
      greetingPrefix: (eventConfig.greetingPrefix || DEFAULT_EVENT_CONFIG.greetingPrefix).slice(0, 80),
      maximumPeople: 2,
      admittedCount: 0,
      status: 'ACTIVE',
      entryTimestamp: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `invitations/${invitationId}`);
  }

  await updateOwnerScheduleDefaults(uid, cleanDate, cleanTime, cleanDefaultClasses, cleanColor).catch(() => {});

  const checkinUrl = resolveInvitationQrTarget({
    qrMode: effectiveQrMode,
    guestEmail: cleanEmail,
    checkinBaseUrl: baseOrigin,
    uniqueCode,
    rawToken: passToken,
  });

  return {
    ok: true,
    invitation: {
      id: invitationId,
      passId,
      passToken,
      uniqueCode,
      firstName: cleanFirst.slice(0, 100),
      lastName: cleanLast.slice(0, 100),
      guestEmail: cleanEmail.slice(0, 200),
      recipientType: cleanType,
      qrMode: effectiveQrMode,
      studentClass: cleanClass,
      cardColor: cleanColor,
      eventDate: cleanDate.slice(0, 120),
      eventTime: cleanTime.slice(0, 120),
      eventVenue: '',
      maximumPeople: 2,
      admittedCount: 0,
      status: 'ACTIVE',
      emailedAt: null,
      createdAt: new Date().toISOString(),
      checkinUrl,
      statusLabel: 'Unused',
    },
  };
}

export async function createBulkInvitations(params: {
  uid: string;
  guests: BulkGuestInput[];
  recipientType: RecipientType;
  qrMode: QrLinkMode;
  defaultClasses?: string;
  cardColor?: InvitationCardColor;
  eventDate: string;
  eventTime: string;
  skipDuplicates: boolean;
  eventConfig: EventConfigData;
  existingInvitations: InvitationRecord[];
  browserOrigin?: string;
  customCheckinBaseUrl?: string;
  onProgress?: (committed: number, total: number) => void;
}): Promise<{
  created: InvitationRecord[];
  skippedCount: number;
}> {
  const {
    uid,
    guests,
    recipientType,
    eventDate,
    eventTime,
    skipDuplicates,
    eventConfig,
    existingInvitations,
    browserOrigin,
    customCheckinBaseUrl,
  } = params;

  const cleanType = normalizeRecipientType(recipientType);
  const cleanDate = (eventDate.trim() || eventConfig.eventDate || DEFAULT_EVENT_CONFIG.eventDate).slice(0, 120);
  const cleanTime = (eventTime.trim() || eventConfig.eventTime || DEFAULT_EVENT_CONFIG.eventTime).slice(0, 120);
  const cleanDefaultClass = normalizeInvitationClass(
    params.defaultClasses ?? eventConfig.selectedClasses ?? ''
  );
  const cleanColor = normalizeCardColor(params.cardColor ?? eventConfig.defaultCardColor ?? 'green');
  const cleanSignOff = (eventConfig.signOff || DEFAULT_EVENT_CONFIG.signOff).slice(0, 120);
  const cleanPrefix = (eventConfig.greetingPrefix || DEFAULT_EVENT_CONFIG.greetingPrefix).slice(0, 80);
  const baseOrigin = buildEffectivePublicOrigin(browserOrigin, customCheckinBaseUrl);

  const seenKeys = new Set(
    existingInvitations
      .filter((r) => r.status === 'ACTIVE')
      .map(
        (r) =>
          `${r.firstName.toLowerCase()}::${r.lastName.toLowerCase()}::${r.eventDate.toLowerCase()}::${(
            r.guestEmail || ''
          ).toLowerCase()}`
      )
  );

  interface PreparedRow {
    invitationId: string;
    passId: string;
    passToken: string;
    uniqueCode: string;
    firstName: string;
    lastName: string;
    guestEmail: string;
    studentClass: string;
    qrMode: QrLinkMode;
  }

  const prepared: PreparedRow[] = [];
  const usedCodes = new Set<string>();
  let skippedCount = 0;

  for (const g of guests) {
    const firstName = (g.firstName || '').trim().replace(/\s+/g, ' ') || (cleanType === 'general' ? 'Guest' : '');
    const lastName = (g.lastName || '').trim().replace(/\s+/g, ' ');
    const rawEmail = (g.email || '').trim();
    const guestEmail = rawEmail && isValidEmailAddress(rawEmail) ? normalizeGuestEmail(rawEmail) : '';
    const studentClass = normalizeInvitationClass(g.studentClass || cleanDefaultClass);

    if (!firstName) {
      skippedCount++;
      continue;
    }

    const isAnonymousNoEmail =
      cleanType === 'general' && firstName.toLowerCase() === 'guest' && !guestEmail;
    const dupKey = `${firstName.toLowerCase()}::${lastName.toLowerCase()}::${cleanDate.toLowerCase()}::${guestEmail}`;
    if (skipDuplicates && !isAnonymousNoEmail && seenKeys.has(dupKey)) {
      skippedCount++;
      continue;
    }
    seenKeys.add(dupKey);

    let uniqueCode = capCodeLength(
      buildInvitationCodeForRecipient(cleanType, firstName, lastName)
    );
    while (usedCodes.has(uniqueCode)) {
      uniqueCode = capCodeLength(
        buildInvitationCodeForRecipient(cleanType, firstName, lastName)
      );
    }
    usedCodes.add(uniqueCode);

    const passToken = generatePassToken(24);
    const passId = `${uniqueCode}__${passToken}`;
    const invitationId = generateId('inv');

    prepared.push({
      invitationId,
      passId,
      passToken,
      uniqueCode,
      firstName: firstName.slice(0, 100),
      lastName: lastName.slice(0, 100),
      guestEmail: guestEmail.slice(0, 200),
      studentClass,
      qrMode: 'checkin',
    });
  }

  const PAIRS_PER_BATCH = 200; // 400 ops per Firestore batch (max 500)
  for (let i = 0; i < prepared.length; i += PAIRS_PER_BATCH) {
    const chunk = prepared.slice(i, i + PAIRS_PER_BATCH);
    const batch = writeBatch(db);
    for (const row of chunk) {
      batch.set(doc(db, 'invitations', row.invitationId), {
        ownerUid: uid,
        passId: row.passId,
        passToken: row.passToken,
        uniqueCode: row.uniqueCode,
        firstName: row.firstName,
        lastName: row.lastName,
        guestEmail: row.guestEmail,
        recipientType: cleanType,
        qrMode: row.qrMode,
        studentClass: row.studentClass,
        cardColor: cleanColor,
        eventDate: cleanDate,
        eventTime: cleanTime,
        eventVenue: '',
        maximumPeople: 2,
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'passes', row.passId), {
        ownerUid: uid,
        invitationId: row.invitationId,
        uniqueCode: row.uniqueCode,
        firstName: row.firstName,
        lastName: row.lastName,
        recipientType: cleanType,
        studentClass: row.studentClass,
        cardColor: cleanColor,
        eventDate: cleanDate,
        eventTime: cleanTime,
        eventVenue: '',
        signOff: cleanSignOff,
        greetingPrefix: cleanPrefix,
        maximumPeople: 2,
        admittedCount: 0,
        status: 'ACTIVE',
        entryTimestamp: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
      params.onProgress?.(Math.min(i + chunk.length, prepared.length), prepared.length);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'invitations');
    }
  }

  await updateOwnerScheduleDefaults(uid, cleanDate, cleanTime, cleanDefaultClass, cleanColor).catch(() => {});

  const nowIso = new Date().toISOString();
  const created: InvitationRecord[] = prepared.map((row) => ({
    id: row.invitationId,
    passId: row.passId,
    passToken: row.passToken,
    uniqueCode: row.uniqueCode,
    firstName: row.firstName,
    lastName: row.lastName,
    guestEmail: row.guestEmail,
    recipientType: cleanType,
    qrMode: row.qrMode,
    studentClass: row.studentClass,
    cardColor: cleanColor,
    eventDate: cleanDate,
    eventTime: cleanTime,
    eventVenue: '',
    maximumPeople: 2,
    admittedCount: 0,
    status: 'ACTIVE',
    emailedAt: null,
    createdAt: nowIso,
    checkinUrl: resolveInvitationQrTarget({
      qrMode: row.qrMode,
      guestEmail: row.guestEmail,
      checkinBaseUrl: baseOrigin,
      uniqueCode: row.uniqueCode,
      rawToken: row.passToken,
    }),
    statusLabel: 'Unused',
  }));

  return { created, skippedCount };
}

export async function updateInvitationStatus(
  invitationId: string,
  passId: string,
  status: 'ACTIVE' | 'REVOKED'
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'invitations', invitationId), {
      status,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'passes', passId), {
      status,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invitations/${invitationId}`);
  }
}

export async function updateInvitationDetails(
  invitationId: string,
  passId: string,
  updates: {
    eventDate?: string;
    eventTime?: string;
    studentClass?: string;
    cardColor?: InvitationCardColor;
  }
): Promise<void> {
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (updates.eventDate !== undefined && updates.eventDate.trim()) {
    payload.eventDate = updates.eventDate.trim().slice(0, 120);
  }
  if (updates.eventTime !== undefined && updates.eventTime.trim()) {
    payload.eventTime = updates.eventTime.trim().slice(0, 120);
  }
  if (updates.studentClass !== undefined) {
    payload.studentClass = normalizeInvitationClass(updates.studentClass);
  }
  if (updates.cardColor !== undefined) {
    payload.cardColor = normalizeCardColor(updates.cardColor);
  }

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'invitations', invitationId), payload);
    if (passId) {
      batch.update(doc(db, 'passes', passId), payload);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `invitations/${invitationId}`);
  }
}

export async function updateInvitationDateTime(
  invitationId: string,
  passId: string,
  eventDate: string,
  eventTime: string,
  studentClass?: string,
  cardColor?: InvitationCardColor
): Promise<void> {
  await updateInvitationDetails(invitationId, passId, {
    eventDate,
    ...(eventTime.trim() ? { eventTime } : {}),
    ...(studentClass !== undefined ? { studentClass } : {}),
    ...(cardColor !== undefined ? { cardColor } : {}),
  });
}

export async function deleteInvitationPair(invitationId: string, passId: string): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'invitations', invitationId));
    if (passId) {
      batch.delete(doc(db, 'passes', passId));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `invitations/${invitationId}`);
  }
}

export async function clearAllOwnerInvitations(uid: string): Promise<void> {
  try {
    const [invSnap, passSnap] = await Promise.all([
      getDocs(query(collection(db, 'invitations'), where('ownerUid', '==', uid))),
      getDocs(query(collection(db, 'passes'), where('ownerUid', '==', uid))),
    ]);
    const refs = [...passSnap.docs.map((d) => d.ref), ...invSnap.docs.map((d) => d.ref)];
    const BATCH_LIMIT = 400;
    for (let i = 0; i < refs.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      for (const ref of refs.slice(i, i + BATCH_LIMIT)) {
        batch.delete(ref);
      }
      await batch.commit();
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, 'invitations');
  }
}

export async function markInvitationsEmailed(ids: string[]): Promise<string> {
  const iso = new Date().toISOString();
  if (ids.length === 0) return iso;
  try {
    const BATCH_LIMIT = 400;
    for (let i = 0; i < ids.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      for (const id of ids.slice(i, i + BATCH_LIMIT)) {
        batch.update(doc(db, 'invitations', id), {
          emailedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return iso;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'invitations');
  }
}

export async function switchAllQrToCheckin(uid: string): Promise<number> {
  try {
    const snap = await getDocs(
      query(
        collection(db, 'invitations'),
        where('ownerUid', '==', uid),
        where('qrMode', '==', 'mailto')
      )
    );
    const docs = snap.docs;
    const BATCH_LIMIT = 400;
    for (let i = 0; i < docs.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      for (const d of docs.slice(i, i + BATCH_LIMIT)) {
        batch.update(d.ref, {
          qrMode: 'checkin',
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return docs.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'invitations');
  }
}

export interface AttendancePassOption {
  id: string; // passId
  uniqueCode: string;
  firstName: string;
  lastName: string;
  cardColor: InvitationCardColor;
  eventDate?: string;
  eventTime?: string;
  admittedCount: number;
  maximumPeople: number;
  status: 'ACTIVE' | 'REVOKED';
}

export function subscribeOwnerPasses(
  uid: string,
  onData: (payload: {
    enteredRecords: RealtimeAttendanceRecord[];
    allRecords: RealtimeAttendanceRecord[];
    availableInvitations: AttendancePassOption[];
  }) => void,
  onError: (err: Error) => void
): () => void {
  const q = query(collection(db, 'passes'), where('ownerUid', '==', uid));
  return onSnapshot(
    q,
    (snapshot) => {
      const available: AttendancePassOption[] = [];
      const entered: RealtimeAttendanceRecord[] = [];
      const allRecords: RealtimeAttendanceRecord[] = [];

      for (const docSnap of snapshot.docs) {
        const d = docSnap.data();
        const maximumPeople = Number(d.maximumPeople || 2);
        const admittedCount = Number(d.admittedCount || 0);
        const status = d.status === 'REVOKED' ? 'REVOKED' : 'ACTIVE';
        const lastEntryAt = toNullableIsoString(d.entryTimestamp);
        const uniqueCode = String(d.uniqueCode || '');
        const firstName = String(d.firstName || '');
        const lastName = String(d.lastName || '');
        const studentClass = normalizeInvitationClass(String(d.studentClass || ''));
        const cardColor = normalizeCardColor(String(d.cardColor || 'green'));
        const eventDate = String(d.eventDate || '');
        const eventTime = String(d.eventTime || '');
        const admission = getAdmissionState(maximumPeople, admittedCount, status);

        if (status === 'ACTIVE') {
          available.push({
            id: docSnap.id,
            uniqueCode,
            firstName,
            lastName,
            cardColor,
            eventDate,
            eventTime,
            admittedCount,
            maximumPeople,
            status,
          });
        }

        const row: RealtimeAttendanceRecord = {
          id: docSnap.id,
          uniqueCode,
          firstName,
          lastName,
          studentClass,
          cardColor,
          eventDate,
          eventTime,
          maximumPeople,
          admittedCount,
          status,
          statusLabel: admission.statusLabel,
          submissionCount: admittedCount > 0 ? 1 : 0,
          lastEntryAt,
          entries:
            admittedCount > 0 && lastEntryAt
              ? [{ id: docSnap.id, peopleEntered: admittedCount, entryTimestamp: lastEntryAt }]
              : [],
        };

        allRecords.push(row);
        if (admittedCount > 0) {
          entered.push(row);
        }
      }

      entered.sort((a, b) => {
        const ta = a.lastEntryAt ? new Date(a.lastEntryAt).getTime() : 0;
        const tb = b.lastEntryAt ? new Date(b.lastEntryAt).getTime() : 0;
        return tb - ta;
      });

      allRecords.sort((a, b) => {
        if (a.admittedCount > 0 && b.admittedCount === 0) return -1;
        if (a.admittedCount === 0 && b.admittedCount > 0) return 1;
        if (a.admittedCount > 0 && b.admittedCount > 0) {
          const ta = a.lastEntryAt ? new Date(a.lastEntryAt).getTime() : 0;
          const tb = b.lastEntryAt ? new Date(b.lastEntryAt).getTime() : 0;
          return tb - ta;
        }
        return `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`);
      });

      available.sort((a, b) => a.uniqueCode.localeCompare(b.uniqueCode));

      onData({ enteredRecords: entered, allRecords, availableInvitations: available });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'passes');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(error)));
      }
    }
  );
}

export async function markPassAttendance(passId: string, peopleEntered: 0 | 1 | 2): Promise<void> {
  const path = `passes/${passId}`;
  try {
    const ref = doc(db, 'passes', passId);
    await updateDoc(ref, {
      admittedCount: peopleEntered,
      entryTimestamp: peopleEntered === 0 ? null : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const uid = auth.currentUser?.uid;
    if (uid) {
      await syncOwnerGateTotal(uid).catch(() => {});
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function clearOwnerAttendance(uid: string): Promise<void> {
  try {
    const snap = await getDocs(query(collection(db, 'passes'), where('ownerUid', '==', uid)));
    const toReset = snap.docs.filter((d) => Number(d.data()?.admittedCount || 0) > 0);
    const BATCH_LIMIT = 400;
    for (let i = 0; i < toReset.length; i += BATCH_LIMIT) {
      const batch = writeBatch(db);
      for (const d of toReset.slice(i, i + BATCH_LIMIT)) {
        batch.update(d.ref, {
          admittedCount: 0,
          entryTimestamp: null,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    await syncOwnerGateTotal(uid, 0).catch(() => {});
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'passes');
  }
}

export async function getPublicPassByToken(
  uniqueCode: string,
  token: string
): Promise<PublicGatePass | null> {
  const cleanCode = uniqueCode.trim();
  const cleanToken = token.trim();
  if (!cleanCode || !cleanToken) return null;

  const passId = `${cleanCode}__${cleanToken}`;
  const path = `passes/${passId}`;
  try {
    const snap = await getDoc(doc(db, 'passes', passId));
    if (!snap.exists()) return null;
    const d = snap.data();
    return {
      passId: snap.id,
      uniqueCode: String(d.uniqueCode || cleanCode),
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
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function recordGatePassEntry(
  passId: string,
  peopleEntered: 1 | 2
): Promise<PublicGatePass> {
  const path = `passes/${passId}`;
  try {
    const ref = doc(db, 'passes', passId);
    await updateDoc(ref, {
      admittedCount: peopleEntered,
      entryTimestamp: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(ref);
    const d = updatedSnap.data() || {};
    return {
      passId: updatedSnap.id,
      uniqueCode: String(d.uniqueCode || ''),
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
      admittedCount: Number(d.admittedCount || peopleEntered),
      status: d.status === 'REVOKED' ? 'REVOKED' : 'ACTIVE',
      entryTimestamp: toNullableIsoString(d.entryTimestamp) || new Date().toISOString(),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
