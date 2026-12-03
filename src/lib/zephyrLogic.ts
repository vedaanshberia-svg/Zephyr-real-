export type InvitationStatus = 'ACTIVE' | 'REVOKED';
export type AttendanceStatusLabel = 'Unused' | 'Partial' | 'Complete' | 'Revoked';
export type QrLinkMode = 'checkin' | 'mailto';
export type RecipientType = 'parent' | 'teacher' | 'general';
export type InvitationCardColor = 'green' | 'red' | 'blue';

export interface InvitationCardPalette {
  id: InvitationCardColor;
  label: string;
  swatchBg: string;
  swatchBorder: string;
  cardGradient: [string, string, string];
  washes: [string, string, string, string];
  waves: [string, string, string];
  frameOuter: string;
  frameInner: string;
  starColor: string;
  dividerLine: string;
  stemStroke: string;
  leaves: [string, string, string, string, string, string, string];
  veinColor: string;
  eyebrowText: string;
  headingText: string;
  highlightedNameText: string;
  leadText: string;
  bodyText: string;
  labelText: string;
  valueText: string;
  footerText: string;
  triptychHeaderText: string;
  triptychNumberText: string;
  stripBorder: string;
  stripDivide: string;
  iconDate: string;
  iconTime: string;
  iconClass: string;
  iconVenue: string;
  noteCardBg: string;
  noteCardBorder: string;
  noteCardText: string;
  passCardBg: string;
  passCardBorder: string;
  passRule: string;
  passKickerText: string;
  passCodeBg: string;
  passCodeBorder: string;
  passCodeText: string;
  passSubtleText: string;
  passValueText: string;
  qrBorder: string;
  emailWrapperBg: string;
  emailCardBorder: string;
  pinHoleBg: string;
}

export const INVITATION_CARD_PALETTES: Record<InvitationCardColor, InvitationCardPalette> = {
  green: {
    id: 'green',
    label: 'Green',
    swatchBg: '#D8ECDF',
    swatchBorder: '#7AA88E',
    cardGradient: ['#FAFDFB', '#F1F8F3', '#E8F3EC'],
    washes: [
      'rgba(154, 206, 178, 0.28)',
      'rgba(182, 222, 198, 0.25)',
      'rgba(202, 228, 196, 0.22)',
      'rgba(218, 236, 208, 0.22)',
    ],
    waves: [
      'rgba(156, 202, 176, 0.28)',
      'rgba(184, 218, 196, 0.34)',
      'rgba(206, 228, 188, 0.24)',
    ],
    frameOuter: '#7FA892',
    frameInner: 'rgba(127, 168, 146, 0.45)',
    starColor: '#729D86',
    dividerLine: 'rgba(127, 168, 146, 0.72)',
    stemStroke: 'rgba(127, 168, 146, 0.72)',
    leaves: [
      'rgba(116, 168, 142, 0.80)',
      'rgba(146, 192, 168, 0.78)',
      'rgba(98, 150, 125, 0.78)',
      'rgba(172, 210, 188, 0.74)',
      'rgba(182, 208, 164, 0.76)',
      'rgba(198, 218, 178, 0.74)',
      'rgba(154, 196, 174, 0.72)',
    ],
    veinColor: 'rgba(250, 253, 251, 0.52)',
    eyebrowText: '#587166',
    headingText: '#2B463A',
    highlightedNameText: '#244034',
    leadText: '#385B4C',
    bodyText: '#425B50',
    labelText: '#5B7368',
    valueText: '#2F483D',
    footerText: '#627B70',
    triptychHeaderText: '#4B7562',
    triptychNumberText: '#56806D',
    stripBorder: 'rgba(127, 168, 146, 0.55)',
    stripDivide: 'rgba(127, 168, 146, 0.48)',
    iconDate: '#4A7C66',
    iconTime: '#5D8E78',
    iconClass: '#44725E',
    iconVenue: '#6D9985',
    noteCardBg: '#EEF6F1',
    noteCardBorder: '#C5DFCF',
    noteCardText: '#364E43',
    passCardBg: '#F8FCF9',
    passCardBorder: '#A7CCB7',
    passRule: '#D5E8DD',
    passKickerText: '#4B7562',
    passCodeBg: '#EBF4EE',
    passCodeBorder: '#BDDAC9',
    passCodeText: '#2F4B3E',
    passSubtleText: '#5B7368',
    passValueText: '#2F483D',
    qrBorder: '#A7CCB7',
    emailWrapperBg: '#EDF5F0',
    emailCardBorder: '#BDD8C8',
    pinHoleBg: '#FAFDFB',
  },
  red: {
    id: 'red',
    label: 'Red',
    swatchBg: '#F7DCDE',
    swatchBorder: '#C77D86',
    cardGradient: ['#FEFAFA', '#FCF1F1', '#F8E8E9'],
    washes: [
      'rgba(232, 168, 174, 0.26)',
      'rgba(244, 194, 190, 0.26)',
      'rgba(222, 180, 194, 0.22)',
      'rgba(242, 206, 198, 0.22)',
    ],
    waves: [
      'rgba(228, 166, 172, 0.28)',
      'rgba(242, 194, 196, 0.36)',
      'rgba(236, 184, 176, 0.24)',
    ],
    frameOuter: '#C98A92',
    frameInner: 'rgba(201, 138, 146, 0.45)',
    starColor: '#B97680',
    dividerLine: 'rgba(201, 138, 146, 0.72)',
    stemStroke: 'rgba(201, 138, 146, 0.72)',
    leaves: [
      'rgba(196, 122, 130, 0.80)',
      'rgba(216, 150, 156, 0.78)',
      'rgba(182, 108, 118, 0.78)',
      'rgba(232, 174, 178, 0.74)',
      'rgba(234, 168, 156, 0.76)',
      'rgba(238, 186, 176, 0.74)',
      'rgba(220, 158, 168, 0.72)',
    ],
    veinColor: 'rgba(254, 250, 250, 0.54)',
    eyebrowText: '#845B62',
    headingText: '#5A2C34',
    highlightedNameText: '#4F242C',
    leadText: '#743B44',
    bodyText: '#664148',
    labelText: '#845C63',
    valueText: '#592F36',
    footerText: '#8C676E',
    triptychHeaderText: '#9B5660',
    triptychNumberText: '#A4626B',
    stripBorder: 'rgba(201, 138, 146, 0.55)',
    stripDivide: 'rgba(201, 138, 146, 0.48)',
    iconDate: '#A85E68',
    iconTime: '#B9767D',
    iconClass: '#98535D',
    iconVenue: '#986375',
    noteCardBg: '#FCF0F1',
    noteCardBorder: '#E8C6CA',
    noteCardText: '#5E383F',
    passCardBg: '#FEF9F9',
    passCardBorder: '#DDAEB4',
    passRule: '#EED5D8',
    passKickerText: '#9B5660',
    passCodeBg: '#F9EBED',
    passCodeBorder: '#E4C0C5',
    passCodeText: '#5A2E35',
    passSubtleText: '#845C63',
    passValueText: '#592F36',
    qrBorder: '#DDAEB4',
    emailWrapperBg: '#F9EEEF',
    emailCardBorder: '#E5C4C8',
    pinHoleBg: '#FEFAFA',
  },
  blue: {
    id: 'blue',
    label: 'Blue',
    swatchBg: '#D8E7F6',
    swatchBorder: '#759DC7',
    cardGradient: ['#FAFCFE', '#F0F6FC', '#E6EFF9'],
    washes: [
      'rgba(154, 194, 232, 0.26)',
      'rgba(178, 210, 238, 0.26)',
      'rgba(184, 196, 236, 0.22)',
      'rgba(176, 218, 232, 0.22)',
    ],
    waves: [
      'rgba(152, 192, 228, 0.28)',
      'rgba(182, 214, 240, 0.36)',
      'rgba(174, 198, 232, 0.24)',
    ],
    frameOuter: '#84A9CC',
    frameInner: 'rgba(132, 169, 204, 0.45)',
    starColor: '#6F96BD',
    dividerLine: 'rgba(132, 169, 204, 0.72)',
    stemStroke: 'rgba(132, 169, 204, 0.72)',
    leaves: [
      'rgba(112, 156, 196, 0.80)',
      'rgba(144, 182, 216, 0.78)',
      'rgba(96, 140, 182, 0.78)',
      'rgba(168, 200, 228, 0.74)',
      'rgba(148, 174, 214, 0.76)',
      'rgba(170, 194, 228, 0.74)',
      'rgba(134, 178, 214, 0.72)',
    ],
    veinColor: 'rgba(250, 252, 254, 0.54)',
    eyebrowText: '#576F88',
    headingText: '#273F5A',
    highlightedNameText: '#20364F',
    leadText: '#355374',
    bodyText: '#3E556E',
    labelText: '#59718A',
    valueText: '#2B4460',
    footerText: '#627991',
    triptychHeaderText: '#4B6E94',
    triptychNumberText: '#577AA0',
    stripBorder: 'rgba(132, 169, 204, 0.55)',
    stripDivide: 'rgba(132, 169, 204, 0.48)',
    iconDate: '#4D79A6',
    iconTime: '#628AB4',
    iconClass: '#426D99',
    iconVenue: '#6E7CA8',
    noteCardBg: '#EEF5FC',
    noteCardBorder: '#C4D9EE',
    noteCardText: '#344B63',
    passCardBg: '#F8FBFE',
    passCardBorder: '#ABC6E2',
    passRule: '#D4E3F2',
    passKickerText: '#4B6E94',
    passCodeBg: '#EAF2FA',
    passCodeBorder: '#BCD3EB',
    passCodeText: '#2A435E',
    passSubtleText: '#59718A',
    passValueText: '#2B4460',
    qrBorder: '#ABC6E2',
    emailWrapperBg: '#EDF4FB',
    emailCardBorder: '#C0D6EB',
    pinHoleBg: '#FAFCFE',
  },
};

export const INVITATION_CARD_COLOR_OPTIONS: readonly InvitationCardPalette[] = [
  INVITATION_CARD_PALETTES.green,
  INVITATION_CARD_PALETTES.red,
  INVITATION_CARD_PALETTES.blue,
];

export function normalizeCardColor(raw?: string | null): InvitationCardColor {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (cleaned === 'red') return 'red';
  if (cleaned === 'blue') return 'blue';
  return 'green';
}

export function getInvitationCardPalette(color?: string | null): InvitationCardPalette {
  return INVITATION_CARD_PALETTES[normalizeCardColor(color)];
}

export function normalizeInvitationClass(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, 120);
}

export const FESTIVAL_ADVISORIES = {
  waterBottles: 'Please carry reusable water bottles.',
  mosquitoRepellent: 'Please apply and carry mosquito repellent.',
  upiPayments:
    'All payments in the Food Court, Thrift Store, etc. will be through UPI ID.',
} as const;

export const QR_PASS_SCAN_NOTE =
  'This QR code will be scanned for registration on the day of Zephyr.';

export const ZEPHYR_LOGO_IMAGE_PATH =
  '/assets/aistudio/zephyr_logo_transparent.png';

export const ZEPHYR_PASS_QR_PREFIX = 'ZPH1.';

export type DateColorSlotEntry = Partial<Record<InvitationCardColor, string>>;
export type DateColorSlotSchedule = Record<string, DateColorSlotEntry>;

export const DEFAULT_DATE_COLOR_SLOTS: DateColorSlotSchedule = {
  '2026-12-09': {
    green: '9:20 AM – 12:15 PM',
    red: '9:30 AM – 12:30 PM',
    blue: '1:15 AM – 4:00 PM',
  },
};

export interface EventConfigData {
  greetingPrefix: string;
  festivalTagline: string;
  eventDate: string;
  eventTime: string;
  eventVenue: string;
  noteOne: string;
  noteTwo: string;
  signOff: string;
  selectedClasses?: string;
  defaultCardColor?: InvitationCardColor;
  dateColorSlots?: DateColorSlotSchedule;
  setupCompleted?: boolean;
}

export const DEFAULT_EVENT_CONFIG: EventConfigData = {
  greetingPrefix: 'Dear Parents of',
  festivalTagline:
    'A celebration of creativity, discovery, talent and innovation, where ideas come to life and possibilities unfold.',
  eventDate: 'Wednesday, 23 December 2026',
  eventTime: '1:30 PM – 5:30 PM',
  eventVenue: '',
  noteOne: '',
  noteTwo: '',
  signOff: 'Sanskriti The Gurukul',
  selectedClasses: '',
  defaultCardColor: 'green',
  dateColorSlots: DEFAULT_DATE_COLOR_SLOTS,
  setupCompleted: false,
};

export function normalizeRecipientType(raw?: string | null): RecipientType {
  const cleaned = String(raw || '').trim().toLowerCase();
  if (cleaned === 'teacher') return 'teacher';
  if (cleaned === 'general' || cleaned === 'anonymous' || cleaned === 'open') return 'general';
  return 'parent';
}

export function formatDisplayVenue(rawVenue?: string | null): string {
  const cleaned = String(rawVenue || '').trim();
  if (!cleaned || cleaned.toLowerCase() === 'school ground') return '';
  return cleaned;
}

export function formatRecipientSalutationParts(
  recipientType: RecipientType | string | undefined,
  fullName: string,
  customPrefix?: string
): { prefix: string; highlighted: string; punctuation: string; fullLine: string } {
  const kind = normalizeRecipientType(recipientType);
  const cleanName = fullName.trim();
  if (kind === 'general') {
    return {
      prefix: 'Welcome to ',
      highlighted: 'Zephyr',
      punctuation: ',',
      fullLine: 'Welcome to Zephyr,',
    };
  }
  if (kind === 'teacher') {
    const target = cleanName || 'Teacher';
    return {
      prefix: 'Dear ',
      highlighted: target,
      punctuation: ',',
      fullLine: `Dear ${target},`,
    };
  }
  const rawPref = (customPrefix || 'Dear Parents of').trim();
  const normalizedPref =
    rawPref.toLowerCase() === 'congratulations' || rawPref.toLowerCase() === 'dear'
      ? 'Dear Parents of'
      : rawPref;
  const punctuation = normalizedPref.toLowerCase().startsWith('dear') ? ',' : '!';
  if (!cleanName) {
    return {
      prefix: 'Dear ',
      highlighted: 'Parents',
      punctuation: ',',
      fullLine: 'Dear Parents,',
    };
  }
  return {
    prefix: `${normalizedPref} `,
    highlighted: cleanName,
    punctuation,
    fullLine: `${normalizedPref} ${cleanName}${punctuation}`,
  };
}

export function formatRecipientLeadLine(
  recipientType: RecipientType | string | undefined,
  fullName: string
): string {
  const kind = normalizeRecipientType(recipientType);
  const cleanName = fullName.trim();
  if (kind === 'general') {
    return 'We warmly welcome you to Zephyr 2026, our annual school festival at Sanskriti The Gurukul.';
  }
  if (kind === 'teacher') {
    return `We warmly welcome ${cleanName || 'you'} to Zephyr 2026, our annual school festival.`;
  }
  return `We warmly welcome the parents of ${cleanName || 'our student'} to Zephyr 2026, our annual school festival.`;
}

export function formatRecipientPage2Heading(
  recipientType: RecipientType | string | undefined
): string {
  const kind = normalizeRecipientType(recipientType);
  if (kind === 'teacher') return 'Educator Highlights & Entry Pass';
  return 'Festival Highlights & Entry Pass';
}

export function formatRecipientPage2Note(
  recipientType: RecipientType | string | undefined,
  fullName: string,
  signOff: string
): string {
  const kind = normalizeRecipientType(recipientType);
  const cleanName = fullName.trim();
  if (kind === 'general') {
    return `An afternoon of student exhibitions, music, theatre, and creative showcases across the ${signOff} campus.`;
  }
  if (kind === 'teacher') {
    return `An afternoon celebrating young curiosity, creative expression, and inspiring mentorship across the campus.`;
  }
  return `An afternoon of student inquiry, music, theatre, and creative showcases celebrating ${cleanName || 'our learners'}.`;
}

export function formatRecipientPassHeading(
  recipientType: RecipientType | string | undefined,
  fullName: string
): string {
  const kind = normalizeRecipientType(recipientType);
  const cleanName = fullName.trim();
  if (kind === 'general') return 'Zephyr Guest Pass';
  if (kind === 'teacher') return cleanName || 'Teacher Guest Pass';
  return cleanName ? `Parents of ${cleanName}` : 'Parent Guest Pass';
}

const SUFFIX_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function sanitizeNameSegment(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function generateRandomSuffix(length = 6): string {
  const bytes = new Uint8Array(length * 2);
  globalThis.crypto.getRandomValues(bytes);
  let result = '';
  let i = 0;
  while (result.length < length) {
    if (i >= bytes.length) {
      globalThis.crypto.getRandomValues(bytes);
      i = 0;
    }
    const byte = bytes[i++];
    const maxValid = Math.floor(256 / SUFFIX_ALPHABET.length) * SUFFIX_ALPHABET.length;
    if (byte < maxValid) {
      result += SUFFIX_ALPHABET[byte % SUFFIX_ALPHABET.length];
    }
  }
  return result;
}

export function formatUniqueInvitationCode(
  firstName: string,
  lastName: string,
  suffix?: string
): string {
  const firstSeg = sanitizeNameSegment(firstName);
  const lastSeg = sanitizeNameSegment(lastName);
  if (!firstSeg) {
    throw new Error('First name must contain alphanumeric characters.');
  }
  const cleanSuffix = suffix ? sanitizeNameSegment(suffix) : generateRandomSuffix(6);
  if (!cleanSuffix) {
    throw new Error('Suffix must contain alphanumeric characters.');
  }
  return lastSeg
    ? `ZEPHYR_26_${firstSeg}_${lastSeg}_${cleanSuffix}`
    : `ZEPHYR_26_${firstSeg}_${cleanSuffix}`;
}

export function buildInvitationCodeForRecipient(
  recipientType: RecipientType | string | undefined,
  firstName: string,
  lastName: string,
  suffix?: string
): string {
  const kind = normalizeRecipientType(recipientType);
  const effectiveFirst = firstName.trim() || (kind === 'general' ? 'Guest' : '');
  return formatUniqueInvitationCode(effectiveFirst, lastName, suffix);
}

export function isValidEmailAddress(raw: string): boolean {
  const cleaned = raw.trim().replace(/^<|>$/g, '');
  return /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(cleaned);
}

export function normalizeGuestEmail(raw: string): string {
  return raw.trim().replace(/^<|>$/g, '').toLowerCase();
}

export function buildEmailQrUri(email: string): string {
  const cleaned = normalizeGuestEmail(email);
  if (!isValidEmailAddress(cleaned)) return '';
  return `mailto:${cleaned}`;
}

export const GATE_SECURITY_CODE = '1001';

export function verifyGateSecurityCode(rawCode: string): boolean {
  return rawCode.trim() === GATE_SECURITY_CODE;
}

export function buildCheckinUrl(baseUrl: string, uniqueCode: string, token: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '');
  return `${cleanBase}/check-in/${encodeURIComponent(uniqueCode)}?token=${encodeURIComponent(token)}`;
}

const GATE_QR_CIPHER_KEY = 'ZPH26_SANSKRITI_PRIVATE_GATE_KEY_9047';

function toUrlSafeBase64(bytes: Uint8Array): string {
  let b64: string;
  if (typeof Buffer !== 'undefined') {
    b64 = Buffer.from(bytes).toString('base64');
  } else {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) {
      bin += String.fromCharCode(bytes[i]);
    }
    b64 = btoa(bin);
  }
  return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function fromUrlSafeBase64(encoded: string): Uint8Array | null {
  try {
    const standard = encoded.replace(/-/g, '+').replace(/_/g, '/');
    const padLen = (4 - (standard.length % 4)) % 4;
    const padded = standard + '='.repeat(padLen);
    if (typeof Buffer !== 'undefined') {
      return new Uint8Array(Buffer.from(padded, 'base64'));
    }
    const bin = atob(padded);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function fnv1a16(bytes: Uint8Array): [number, number] {
  let hash = 0x811c9dc5;
  for (let i = 0; i < bytes.length; i++) {
    hash ^= bytes[i];
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return [(hash >>> 8) & 0xff, hash & 0xff];
}

function cipherGatePayloadBytes(bytes: Uint8Array): Uint8Array {
  const keyBytes = new TextEncoder().encode(GATE_QR_CIPHER_KEY);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    const mask = keyBytes[(i * 7 + 3) % keyBytes.length] ^ ((i * 37 + 19) & 0xff);
    out[i] = bytes[i] ^ mask;
  }
  return out;
}

export function encodeEncryptedPassQr(uniqueCode: string, token: string): string {
  const cleanCode = uniqueCode.trim();
  const cleanToken = token.trim();
  const payloadBytes = new TextEncoder().encode(`${cleanCode}|${cleanToken}`);
  const [c1, c2] = fnv1a16(payloadBytes);
  const plain = new Uint8Array(payloadBytes.length + 2);
  plain[0] = c1;
  plain[1] = c2;
  plain.set(payloadBytes, 2);
  const encrypted = cipherGatePayloadBytes(plain);
  return `${ZEPHYR_PASS_QR_PREFIX}${toUrlSafeBase64(encrypted)}`;
}

export function decodeEncryptedPassQr(rawText: string): ParsedScannedPass | null {
  const trimmed = rawText.trim();
  if (!trimmed.startsWith(ZEPHYR_PASS_QR_PREFIX)) return null;
  const body = trimmed.slice(ZEPHYR_PASS_QR_PREFIX.length);
  if (!body || !/^[A-Za-z0-9_-]+$/.test(body)) return null;

  const encrypted = fromUrlSafeBase64(body);
  if (!encrypted || encrypted.length < 6) return null;

  const plain = cipherGatePayloadBytes(encrypted);
  const c1 = plain[0];
  const c2 = plain[1];
  const payloadBytes = plain.slice(2);
  const [expected1, expected2] = fnv1a16(payloadBytes);
  if (c1 !== expected1 || c2 !== expected2) return null;

  try {
    const decoded = new TextDecoder().decode(payloadBytes);
    const sepIdx = decoded.indexOf('|');
    if (sepIdx <= 0) return null;
    const uniqueCode = decoded.slice(0, sepIdx).trim();
    const token = decoded.slice(sepIdx + 1).trim();
    if (
      !/^[A-Za-z0-9_-]{4,80}$/.test(uniqueCode) ||
      !/^[A-Za-z0-9_-]{4,80}$/.test(token)
    ) {
      return null;
    }
    return { uniqueCode, token };
  } catch {
    return null;
  }
}

export function isOneTimePassAlreadyScanned(admittedCount: number): boolean {
  return Number.isFinite(admittedCount) && admittedCount > 0;
}

export function validateUniqueIdConfirmation(
  typedUniqueId: string,
  expectedUniqueCode: string
): boolean {
  const a = typedUniqueId.trim().toUpperCase();
  const b = expectedUniqueCode.trim().toUpperCase();
  return Boolean(a) && a === b;
}

export function resolveInvitationQrTarget(params: {
  qrMode?: string | null;
  guestEmail?: string | null;
  checkinBaseUrl: string;
  uniqueCode: string;
  rawToken: string;
}): string {
  const emailUri =
    params.qrMode === 'mailto' && params.guestEmail
      ? buildEmailQrUri(params.guestEmail)
      : '';
  if (emailUri) return emailUri;
  return encodeEncryptedPassQr(params.uniqueCode, params.rawToken);
}

function isLocalHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase();
  return (
    lower === 'localhost' ||
    lower === '127.0.0.1' ||
    lower === '0.0.0.0' ||
    lower === '::1' ||
    lower === '[::1]' ||
    lower.endsWith('.local')
  );
}

export function normalizePublicOrigin(rawOrigin: string): string {
  const trimmed = rawOrigin.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const local = isLocalHostname(parsed.hostname);
    let hostname = parsed.hostname;
    if (/^ais-dev-/i.test(hostname)) {
      hostname = hostname.replace(/^ais-dev-/i, 'ais-pre-');
    }
    const protocol = local ? parsed.protocol : 'https:';
    const portPart = !local && (parsed.port === '80' || parsed.port === '443' || !parsed.port)
      ? ''
      : parsed.port
      ? `:${parsed.port}`
      : '';
    return `${protocol}//${hostname}${portPart}`;
  } catch {
    return trimmed;
  }
}

export function buildScannerUrl(baseUrl: string): string {
  const normalized = normalizePublicOrigin(baseUrl) || baseUrl.trim().replace(/\/+$/, '');
  if (!normalized) return '/scanner';
  return `${normalized}/scanner`;
}

export interface ParsedScannedPass {
  uniqueCode: string;
  token: string;
}

export function parseScannedPassUrl(
  rawInput: string,
  fallbackToken = ''
): ParsedScannedPass | null {
  const trimmed = rawInput.trim();
  const cleanFallbackToken = fallbackToken.trim();
  if (!trimmed) return null;

  const encryptedDecoded = decodeEncryptedPassQr(trimmed);
  if (encryptedDecoded) {
    return encryptedDecoded;
  }

  if (
    /^https?:\/\//i.test(trimmed) ||
    trimmed.includes('/check-in/') ||
    trimmed.includes('/gate/')
  ) {
    try {
      const parsedUrl = /^https?:\/\//i.test(trimmed)
        ? new URL(trimmed)
        : new URL(trimmed.startsWith('/') ? trimmed : `/${trimmed}`, 'https://gate.local');
      const parts = parsedUrl.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => p === 'check-in' || p === 'gate');
      const extractedCode =
        idx !== -1 && parts[idx + 1] ? decodeURIComponent(parts[idx + 1]).trim() : '';
      const extractedToken = (parsedUrl.searchParams.get('token') || cleanFallbackToken).trim();
      if (extractedCode && extractedToken) {
        return { uniqueCode: extractedCode, token: extractedToken };
      }
      return null;
    } catch {
      return null;
    }
  }

  if (/^ZEPHYR_[A-Z0-9_]+$/i.test(trimmed) && cleanFallbackToken) {
    return { uniqueCode: trimmed.toUpperCase(), token: cleanFallbackToken };
  }

  return null;
}

export interface ResolveBaseUrlInput {
  requestOrigin?: string;
  clientOrigin?: string;
  envAppUrl?: string;
  envSharedAppUrl?: string;
  publicCheckinUrl?: string;
  overrideUrl?: string;
}

export function resolvePublicCheckinBaseUrl(input: ResolveBaseUrlInput): {
  checkinBaseUrl: string;
  isDevPreviewOrigin: boolean;
  suggestedSharedUrl: string;
} {
  const rawReqOrigin = (input.requestOrigin || '').trim().replace(/\/+$/, '');
  const isDevPreviewOrigin = /^https?:\/\/ais-dev-/i.test(rawReqOrigin);
  const suggestedSharedUrl = isDevPreviewOrigin ? normalizePublicOrigin(rawReqOrigin) : '';

  const explicit =
    (input.publicCheckinUrl || '').trim() || (input.overrideUrl || '').trim();
  if (explicit) {
    return {
      checkinBaseUrl: normalizePublicOrigin(explicit),
      isDevPreviewOrigin,
      suggestedSharedUrl,
    };
  }

  const candidates = [
    input.clientOrigin || '',
    rawReqOrigin,
    input.envSharedAppUrl || '',
    input.envAppUrl || '',
  ];

  for (const candidate of candidates) {
    const normalized = normalizePublicOrigin(candidate);
    if (!normalized) continue;
    try {
      const parsed = new URL(normalized);
      if (!isLocalHostname(parsed.hostname)) {
        return {
          checkinBaseUrl: normalized,
          isDevPreviewOrigin,
          suggestedSharedUrl,
        };
      }
    } catch {
      // skip invalid candidate
    }
  }

  return {
    checkinBaseUrl: normalizePublicOrigin(rawReqOrigin) || 'http://localhost:3000',
    isDevPreviewOrigin,
    suggestedSharedUrl,
  };
}

export function normalizeCheckinUrlForBrowser(checkinUrl: string, browserOrigin: string): string {
  const cleanBrowserOrigin = normalizePublicOrigin(browserOrigin);
  if (!checkinUrl) return '';
  const trimmed = checkinUrl.trim();
  if (/^mailto:/i.test(trimmed) || trimmed.startsWith(ZEPHYR_PASS_QR_PREFIX)) {
    return trimmed;
  }
  try {
    const target = new URL(checkinUrl);
    if (cleanBrowserOrigin) {
      const browserParsed = new URL(cleanBrowserOrigin);
      if (!isLocalHostname(browserParsed.hostname)) {
        return `${cleanBrowserOrigin}${target.pathname}${target.search}`;
      }
    }
    const normalizedTargetOrigin = normalizePublicOrigin(target.origin);
    return `${normalizedTargetOrigin}${target.pathname}${target.search}`;
  } catch {
    return checkinUrl;
  }
}

export interface CsvGuestRow {
  firstName: string;
  lastName: string;
  email?: string;
  studentClass?: string;
  className?: string;
  sectionName?: string;
  instruction?: string;
  rowNumber: number;
}

export interface CsvParseError {
  rowNumber: number;
  raw: string;
  reason: string;
}

function normalizeSectionToken(raw?: string | null): string {
  const cleaned = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (/^[a-z]$/i.test(cleaned)) return cleaned.toUpperCase();
  const secPrefix = /^(?:sec(?:tion)?|div(?:ision)?)\.?\s*[-:]?\s*([a-z0-9]+)$/i.exec(cleaned);
  if (secPrefix) {
    return secPrefix[1].length === 1 ? secPrefix[1].toUpperCase() : secPrefix[1];
  }
  return cleaned.slice(0, 30);
}

function normalizeClassLabel(rawClass: string): string {
  const cleaned = rawClass.trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  if (/^\d{1,2}$/.test(cleaned)) return `Class ${cleaned}`;
  if (/^(?:i|ii|iii|iv|v|vi|vii|viii|ix|x|xi|xii)$/i.test(cleaned)) {
    return `Class ${cleaned.toUpperCase()}`;
  }
  const prefixed = /^(class|grade|std)\.?\s*(.+)$/i.exec(cleaned);
  if (prefixed) {
    const label = prefixed[1].charAt(0).toUpperCase() + prefixed[1].slice(1).toLowerCase();
    return `${label} ${prefixed[2].trim()}`;
  }
  return cleaned;
}

export function extractClassAndSection(
  rawClass?: string | null,
  rawSection?: string | null
): {
  className: string;
  sectionName: string;
  displayClass: string;
} {
  let cleanClass = String(rawClass || '').trim().replace(/\s+/g, ' ');
  let cleanSection = normalizeSectionToken(rawSection);

  if (cleanClass && !cleanSection) {
    // Numeric class + single-letter section e.g. "8A", "Class 8-B", "Grade 10 A"
    const numSecMatch = /^(?:(class|grade|std)\.?\s*)?(\d{1,2})\s*[-\s]?\s*([a-z])$/i.exec(
      cleanClass
    );
    if (numSecMatch) {
      const prefix = numSecMatch[1]
        ? numSecMatch[1].charAt(0).toUpperCase() + numSecMatch[1].slice(1).toLowerCase()
        : 'Class';
      const numPart = numSecMatch[2];
      const secPart = numSecMatch[3].toUpperCase();
      return {
        className: `${prefix} ${numPart}`,
        sectionName: secPart,
        displayClass: normalizeInvitationClass(`${prefix} ${numPart}${secPart}`),
      };
    }

    // Roman numeral class + separated single-letter section e.g. "VIII-A", "Class IX B"
    const romanSecMatch =
      /^(?:(class|grade|std)\.?\s*)?(xii|xi|viii|vii|vi|iv|ix|iii|ii|i|v|x)\s*[-\s]\s*([a-z])$/i.exec(
        cleanClass
      );
    if (romanSecMatch) {
      const prefix = romanSecMatch[1]
        ? romanSecMatch[1].charAt(0).toUpperCase() + romanSecMatch[1].slice(1).toLowerCase()
        : 'Class';
      const romanPart = romanSecMatch[2].toUpperCase();
      const secPart = romanSecMatch[3].toUpperCase();
      return {
        className: `${prefix} ${romanPart}`,
        sectionName: secPart,
        displayClass: normalizeInvitationClass(`${prefix} ${romanPart}${secPart}`),
      };
    }
  }

  if (cleanClass && cleanSection) {
    // If rawClass already ends with the section letter (e.g., "Class 8A" + "A"), avoid doubling
    const strippedMatch = new RegExp(
      `^(.+?)[\\s-]*${cleanSection.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`,
      'i'
    ).exec(cleanClass);
    if (strippedMatch && strippedMatch[1].trim()) {
      cleanClass = strippedMatch[1].trim();
    }
  }

  const className = cleanClass ? normalizeClassLabel(cleanClass) : '';
  const sectionName = cleanSection;

  let displayClass = '';
  if (className && sectionName) {
    displayClass =
      sectionName.length === 1 && /\d$/.test(className)
        ? `${className}${sectionName}`
        : `${className} ${sectionName}`;
  } else if (className) {
    displayClass = className;
  } else if (sectionName) {
    displayClass = sectionName.length === 1 ? `Section ${sectionName}` : sectionName;
  }

  return {
    className,
    sectionName,
    displayClass: normalizeInvitationClass(displayClass),
  };
}

export interface CsvClassSectionSummary {
  classes: string[];
  allSections: string[];
  sectionsByClass: Record<string, string[]>;
  hasClassMetadata: boolean;
  instructions: string[];
}

export function summarizeCsvClassesAndSections(
  rows: readonly CsvGuestRow[]
): CsvClassSectionSummary {
  const classSet = new Set<string>();
  const allSectionsSet = new Set<string>();
  const sectionsMap = new Map<string, Set<string>>();
  const instructionSet = new Set<string>();

  for (const row of rows) {
    const cls = (row.className || row.studentClass || '').trim();
    const sec = (row.sectionName || '').trim();
    if (cls) {
      classSet.add(cls);
      if (!sectionsMap.has(cls)) {
        sectionsMap.set(cls, new Set<string>());
      }
      if (sec) {
        sectionsMap.get(cls)!.add(sec);
      }
    }
    if (sec) {
      allSectionsSet.add(sec);
    }
    if (row.instruction && row.instruction.trim()) {
      instructionSet.add(row.instruction.trim());
    }
  }

  const sortAlphaNum = (a: string, b: string) =>
    a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });

  const classes = Array.from(classSet).sort(sortAlphaNum);
  const allSections = Array.from(allSectionsSet).sort(sortAlphaNum);
  const sectionsByClass: Record<string, string[]> = {};
  for (const cls of classes) {
    sectionsByClass[cls] = Array.from(sectionsMap.get(cls) || []).sort(sortAlphaNum);
  }

  return {
    classes,
    allSections,
    sectionsByClass,
    hasClassMetadata: classes.length > 0 || allSections.length > 0,
    instructions: Array.from(instructionSet),
  };
}

export function filterCsvGuestRowsByClassAndSection(
  rows: readonly CsvGuestRow[],
  options: {
    selectedClass?: string;
    selectedSections?: readonly string[];
  }
): CsvGuestRow[] {
  const targetClass = (options.selectedClass || '').trim().toLowerCase();
  const targetSections = new Set(
    (options.selectedSections || [])
      .map((s) => s.trim().toLowerCase())
      .filter((s) => s && s !== 'all')
  );

  return rows.filter((row) => {
    const rowClass = (row.className || row.studentClass || '').trim().toLowerCase();
    const rowSection = (row.sectionName || '').trim().toLowerCase();

    if (targetClass && targetClass !== 'all' && rowClass !== targetClass) {
      return false;
    }
    if (targetSections.size > 0 && !targetSections.has(rowSection)) {
      return false;
    }
    return true;
  });
}

export function formatSelectedClassFilterLabel(
  selectedClass?: string,
  selectedSections?: readonly string[]
): string {
  const cleanClass = (selectedClass || '').trim();
  const cleanSections = (selectedSections || [])
    .map((s) => s.trim())
    .filter((s) => s && s.toLowerCase() !== 'all');

  if (!cleanClass || cleanClass.toLowerCase() === 'all') {
    if (cleanSections.length === 0) return '';
    return cleanSections.length === 1
      ? `Section ${cleanSections[0]}`
      : `Sections ${cleanSections.join(', ')}`;
  }

  if (cleanSections.length === 0) {
    return normalizeInvitationClass(cleanClass);
  }
  if (cleanSections.length === 1) {
    return extractClassAndSection(cleanClass, cleanSections[0]).displayClass;
  }
  return normalizeInvitationClass(`${cleanClass} (${cleanSections.join(', ')})`);
}

function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const cleaned = fullName.trim().replace(/\s+/g, ' ');
  if (!cleaned) return { firstName: '', lastName: '' };
  const words = cleaned.split(/\s+/).filter(Boolean);
  return {
    firstName: words[0] || '',
    lastName: words.slice(1).join(' '),
  };
}

function extractEmailFromLine(line: string): { namePart: string; email: string } {
  // Handle "Name <email@domain.com>"
  const angleMatch = /<([^\s<>]+@[^\s<>]+\.[^\s<>]+)>/.exec(line);
  if (angleMatch && isValidEmailAddress(angleMatch[1])) {
    const email = normalizeGuestEmail(angleMatch[1]);
    const namePart = line.replace(angleMatch[0], ' ').replace(/[,\t|]+$/, '').trim();
    return { namePart, email };
  }

  // Handle tab, pipe, semicolon, or comma delimited fields (e.g., "Aarav Sharma, aarav@example.com" or "Aarav, Sharma, aarav@example.com")
  const delimited = /[\t|;,]/.test(line);
  if (delimited) {
    const parts = line
      .split(/[\t|;,]/)
      .map((p) => p.trim().replace(/^["']|["']$/g, '').trim())
      .filter(Boolean);
    const emailIndex = parts.findIndex((p) => isValidEmailAddress(p));
    if (emailIndex !== -1) {
      const email = normalizeGuestEmail(parts[emailIndex]);
      const nameSegments = parts.filter((_, idx) => idx !== emailIndex);
      return { namePart: nameSegments.join(' '), email };
    }
  }

  // Handle space-separated token (e.g., "Aarav Sharma aarav@example.com")
  const tokens = line.split(/\s+/).filter(Boolean);
  const emailIdx = tokens.findIndex((t) => isValidEmailAddress(t.replace(/[,;]+$/, '')));
  if (emailIdx !== -1) {
    const email = normalizeGuestEmail(tokens[emailIdx].replace(/[,;]+$/, ''));
    const nameTokens = tokens.filter((_, idx) => idx !== emailIdx);
    return { namePart: nameTokens.join(' '), email };
  }

  return { namePart: line, email: '' };
}

export function parseBulkNameLines(
  inputText: string,
  options?: { recipientType?: RecipientType }
): {
  valid: CsvGuestRow[];
  errors: CsvParseError[];
} {
  const recipientType = normalizeRecipientType(options?.recipientType);
  const lines = inputText.replace(/^\uFEFF/, '').split(/\r?\n/);
  const valid: CsvGuestRow[] = [];
  const errors: CsvParseError[] = [];

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx];
    // Strip common numbered/bulleted prefixes like "1. ", "2) ", "- ", "* "
    const cleanedLine = raw
      .trim()
      .replace(/^(?:\d+[.)]\s+|[-*•]\s+)/, '')
      .trim();
    if (!cleanedLine) continue;

    // Skip optional header row like "Name, Email" or "First Name, Last Name, Email" or "Email"
    if (
      idx === 0 &&
      (/^(?:first[\s_-]*name|full[\s_-]*name|name|guest[\s_-]*name)\b/i.test(cleanedLine) &&
        /\b(?:email|e-mail|last[\s_-]*name)\b/i.test(cleanedLine)) ||
      (idx === 0 && /^(?:email|e-mail|email[\s_-]*address)$/i.test(cleanedLine))
    ) {
      continue;
    }

    const bracketClassMatch = /\s*\[Class:\s*([^\]]+)\]\s*$/i.exec(cleanedLine);
    const extractedClass = bracketClassMatch
      ? normalizeInvitationClass(bracketClassMatch[1])
      : '';
    const lineWithoutClass = bracketClassMatch
      ? cleanedLine.slice(0, bracketClassMatch.index).trim()
      : cleanedLine;
    if (!lineWithoutClass) continue;

    const { namePart, email } = extractEmailFromLine(lineWithoutClass);

    const isAnonymousPhrase = /^nobody(?:'s|s)?\s*name$/i.test(namePart.trim());

    let firstName = '';
    let lastName = '';

    if (isAnonymousPhrase || (recipientType === 'general' && email && !namePart.trim())) {
      firstName = 'Guest';
      lastName = '';
    } else if (!email && namePart.includes(',')) {
      const parts = namePart
        .split(',')
        .map((p) => p.trim().replace(/\s+/g, ' '))
        .filter(Boolean);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ');
    } else {
      const split = splitFullName(namePart);
      firstName = split.firstName;
      lastName = split.lastName;
    }

    const firstSeg = sanitizeNameSegment(firstName);
    if (!firstSeg) {
      if (email) {
        valid.push({
          firstName: 'Guest',
          lastName: '',
          email,
          ...(extractedClass ? { studentClass: extractedClass } : {}),
          rowNumber: idx + 1,
        });
        continue;
      }
      errors.push({
        rowNumber: idx + 1,
        raw,
        reason: 'Name must contain letters or numbers.',
      });
      continue;
    }

    const classInfo = extractedClass ? extractClassAndSection(extractedClass) : null;
    valid.push({
      firstName,
      lastName,
      ...(email ? { email } : {}),
      ...(extractedClass ? { studentClass: extractedClass } : {}),
      ...(classInfo?.className ? { className: classInfo.className } : {}),
      ...(classInfo?.sectionName ? { sectionName: classInfo.sectionName } : {}),
      rowNumber: idx + 1,
    });
  }

  return { valid, errors };
}

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsvGuestRows(csvText: string): {
  valid: CsvGuestRow[];
  errors: CsvParseError[];
} {
  const clean = csvText.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/);
  const valid: CsvGuestRow[] = [];
  const errors: CsvParseError[] = [];

  let headerDetected = false;
  let nameIdx = -1;
  let firstIdx = 0;
  let lastIdx = 1;
  let emailIdx = -1;
  let classIdx = 2;
  let sectionIdx = -1;
  let instructionIdx = -1;

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx];
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const cells = splitCsvLine(trimmed);

    if (!headerDetected && valid.length === 0 && errors.length === 0) {
      const lowerCells = cells.map((c) => c.toLowerCase().trim());
      const fIdx = lowerCells.findIndex((c) =>
        /^(?:first[\s_-]*name|student[\s_-]*first[\s_-]*name)$/.test(c)
      );
      const lIdx = lowerCells.findIndex((c) =>
        /^(?:last[\s_-]*name|surname|student[\s_-]*last[\s_-]*name)$/.test(c)
      );
      const nIdx = lowerCells.findIndex((c) =>
        /^(?:full[\s_-]*name|student[\s_-]*name|child[\s_-]*name|name|guest[\s_-]*name|student)$/.test(c)
      );
      const eIdx = lowerCells.findIndex((c) =>
        /^(?:email|e-mail|email[\s_-]*address|mail|parent[\s_-]*email|guardian[\s_-]*email)$/.test(
          c
        )
      );
      const cIdx = lowerCells.findIndex((c) =>
        /^(?:class|student[\s_-]*class|class[\s_-]*name|grade|std|standard)$/.test(c)
      );
      const sIdx = lowerCells.findIndex((c) =>
        /^(?:section|sec|div|division|class[\s_-]*section)$/.test(c)
      );
      const iIdx = lowerCells.findIndex((c) =>
        /^(?:class[\s_-]*instruction|instruction|instructions|note|notes|remark|remarks)$/.test(c)
      );

      if (fIdx !== -1 || nIdx !== -1) {
        headerDetected = true;
        nameIdx = nIdx;
        firstIdx = fIdx !== -1 ? fIdx : 0;
        lastIdx = lIdx;
        emailIdx = eIdx;
        classIdx = cIdx;
        sectionIdx = sIdx;
        instructionIdx = iIdx;
        continue;
      }
    }

    // Headered "Name, Email, Class, Section, ..." mode
    if (headerDetected && nameIdx !== -1) {
      const fullName = (cells[nameIdx] ?? '').trim();
      const rawEmail = emailIdx !== -1 ? (cells[emailIdx] ?? '').trim() : '';
      const rawClass = classIdx !== -1 ? (cells[classIdx] ?? '').trim() : '';
      const rawSection = sectionIdx !== -1 ? (cells[sectionIdx] ?? '').trim() : '';
      const rawInstruction = instructionIdx !== -1 ? (cells[instructionIdx] ?? '').trim() : '';
      const { firstName, lastName } = splitFullName(fullName);
      if (!firstName || !sanitizeNameSegment(firstName)) {
        errors.push({
          rowNumber: idx + 1,
          raw,
          reason: 'Missing guest name.',
        });
        continue;
      }
      if (rawEmail && !isValidEmailAddress(rawEmail)) {
        errors.push({
          rowNumber: idx + 1,
          raw,
          reason: `Invalid email address: ${rawEmail}`,
        });
        continue;
      }
      const classMeta = extractClassAndSection(rawClass, rawSection);
      valid.push({
        firstName,
        lastName,
        ...(rawEmail ? { email: normalizeGuestEmail(rawEmail) } : {}),
        ...(classMeta.displayClass ? { studentClass: classMeta.displayClass } : {}),
        ...(classMeta.className ? { className: classMeta.className } : {}),
        ...(classMeta.sectionName ? { sectionName: classMeta.sectionName } : {}),
        ...(rawInstruction ? { instruction: rawInstruction.replace(/\s+/g, ' ') } : {}),
        rowNumber: idx + 1,
      });
      continue;
    }

    // Headered First/Last mode
    if (headerDetected) {
      const colFirst = (cells[firstIdx] ?? '').trim();
      const colLast = lastIdx !== -1 ? (cells[lastIdx] ?? '').trim() : '';
      const rawEmail = emailIdx !== -1 ? (cells[emailIdx] ?? '').trim() : '';
      const rawClass = classIdx !== -1 ? (cells[classIdx] ?? '').trim() : '';
      const rawSection = sectionIdx !== -1 ? (cells[sectionIdx] ?? '').trim() : '';
      const rawInstruction = instructionIdx !== -1 ? (cells[instructionIdx] ?? '').trim() : '';

      if (!colFirst || (lastIdx !== -1 && !colLast)) {
        errors.push({
          rowNumber: idx + 1,
          raw,
          reason: 'Missing First Name or Last Name.',
        });
        continue;
      }
      if (!sanitizeNameSegment(colFirst) || (colLast && !sanitizeNameSegment(colLast))) {
        errors.push({
          rowNumber: idx + 1,
          raw,
          reason: 'Name must contain valid letters or numbers.',
        });
        continue;
      }
      if (rawEmail && !isValidEmailAddress(rawEmail)) {
        errors.push({
          rowNumber: idx + 1,
          raw,
          reason: `Invalid email address: ${rawEmail}`,
        });
        continue;
      }
      const classMeta = extractClassAndSection(rawClass, rawSection);
      valid.push({
        firstName: colFirst.replace(/\s+/g, ' '),
        lastName: colLast.replace(/\s+/g, ' '),
        ...(rawEmail ? { email: normalizeGuestEmail(rawEmail) } : {}),
        ...(classMeta.displayClass ? { studentClass: classMeta.displayClass } : {}),
        ...(classMeta.className ? { className: classMeta.className } : {}),
        ...(classMeta.sectionName ? { sectionName: classMeta.sectionName } : {}),
        ...(rawInstruction ? { instruction: rawInstruction.replace(/\s+/g, ' ') } : {}),
        rowNumber: idx + 1,
      });
      continue;
    }

    // Headerless fallback: detect 2-col "Name, Email" or multi-col "First, Last, ..."
    const col0 = (cells[0] ?? '').trim();
    const col1 = (cells[1] ?? '').trim();
    const col2 = (cells[2] ?? '').trim();

    if (cells.length >= 2 && col0 && isValidEmailAddress(col1)) {
      const { firstName, lastName } = splitFullName(col0);
      if (sanitizeNameSegment(firstName)) {
        const extraClass = col2 || '';
        const extraSection = (cells[3] ?? '').trim();
        const classMeta = extractClassAndSection(extraClass, extraSection);
        valid.push({
          firstName,
          lastName,
          email: normalizeGuestEmail(col1),
          ...(classMeta.displayClass ? { studentClass: classMeta.displayClass } : {}),
          ...(classMeta.className ? { className: classMeta.className } : {}),
          ...(classMeta.sectionName ? { sectionName: classMeta.sectionName } : {}),
          rowNumber: idx + 1,
        });
        continue;
      }
    }

    if (cells.length < 2 || !col0 || !col1) {
      errors.push({
        rowNumber: idx + 1,
        raw,
        reason: 'Missing First Name or Last Name.',
      });
      continue;
    }

    const firstSeg = sanitizeNameSegment(col0);
    const lastSeg = sanitizeNameSegment(col1);
    if (!firstSeg || !lastSeg) {
      errors.push({
        rowNumber: idx + 1,
        raw,
        reason: 'First Name and Last Name must contain valid letters or numbers.',
      });
      continue;
    }

    const tailCells = cells.slice(2).map((c) => c.trim());
    const emailIdxTail = tailCells.findIndex((c) => isValidEmailAddress(c));
    const email = emailIdxTail !== -1 ? normalizeGuestEmail(tailCells[emailIdxTail]) : undefined;
    const classTokens = tailCells.filter((_, tIdx) => tIdx !== emailIdxTail).filter(Boolean);
    const classMeta = extractClassAndSection(classTokens[0], classTokens[1]);

    valid.push({
      firstName: col0.replace(/\s+/g, ' '),
      lastName: col1.replace(/\s+/g, ' '),
      ...(email ? { email } : {}),
      ...(classMeta.displayClass ? { studentClass: classMeta.displayClass } : {}),
      ...(classMeta.className ? { className: classMeta.className } : {}),
      ...(classMeta.sectionName ? { sectionName: classMeta.sectionName } : {}),
      rowNumber: idx + 1,
    });
  }

  return { valid, errors };
}

export interface AdmissionState {
  remaining: number;
  allowedChoices: number[];
  isFull: boolean;
  isRevoked: boolean;
  statusLabel: AttendanceStatusLabel;
}

export function getAdmissionState(
  maximumPeople: number,
  admittedCount: number,
  status: string
): AdmissionState {
  if (status === 'REVOKED') {
    return {
      remaining: 0,
      allowedChoices: [],
      isFull: false,
      isRevoked: true,
      statusLabel: 'Revoked',
    };
  }
  const safeMax = Math.min(Math.max(maximumPeople, 0), 2);
  const safeAdmitted = Math.max(0, admittedCount);
  const remaining = Math.max(0, safeMax - safeAdmitted);
  // Active passes always allow choosing 1 or 2 so re-scanning updates the count for that Unique ID
  const allowedChoices: number[] = safeMax >= 2 ? [1, 2] : safeMax === 1 ? [1] : [];

  let statusLabel: AttendanceStatusLabel = 'Unused';
  if (remaining === 0) statusLabel = 'Complete';
  else if (safeAdmitted > 0) statusLabel = 'Partial';

  return {
    remaining,
    allowedChoices,
    isFull: remaining === 0,
    isRevoked: false,
    statusLabel,
  };
}

export function validateAdmissionRequest(
  maximumPeople: number,
  _admittedCount: number,
  status: string,
  requestedPeople: number
): { ok: true } | { ok: false; code: number; message: string } {
  if (status === 'REVOKED') {
    return {
      ok: false,
      code: 403,
      message: 'This invitation has been revoked and cannot be used for entry.',
    };
  }
  if (!Number.isInteger(requestedPeople) || (requestedPeople !== 1 && requestedPeople !== 2)) {
    return {
      ok: false,
      code: 400,
      message: 'Only 1 or 2 people may be admitted per invitation.',
    };
  }
  const safeMax = Math.min(Math.max(maximumPeople, 0), 2);
  if (requestedPeople > safeMax) {
    return {
      ok: false,
      code: 409,
      message: `A maximum of ${safeMax} people may be admitted for this invitation.`,
    };
  }
  return { ok: true };
}

export interface AttendanceStats {
  totalInvitations: number;
  totalPeopleAdmitted: number;
  noEntryCount: number;
  partialCount: number;
  fullCount: number;
  revokedCount: number;
}

export function computeAttendanceStats(
  invitationList: Array<{ admittedCount: number; maximumPeople: number; status: string }>,
  entryList: Array<{ peopleEntered: number }>
): AttendanceStats {
  let noEntryCount = 0;
  let partialCount = 0;
  let fullCount = 0;
  let revokedCount = 0;

  for (const inv of invitationList) {
    const state = getAdmissionState(inv.maximumPeople, inv.admittedCount, inv.status);
    if (state.statusLabel === 'Revoked') revokedCount++;
    else if (state.statusLabel === 'Complete') fullCount++;
    else if (state.statusLabel === 'Partial') partialCount++;
    else noEntryCount++;
  }

  const totalPeopleAdmitted = entryList.reduce(
    (sum, rec) => sum + (Number.isFinite(rec.peopleEntered) ? rec.peopleEntered : 0),
    0
  );

  return {
    totalInvitations: invitationList.length,
    totalPeopleAdmitted,
    noEntryCount,
    partialCount,
    fullCount,
    revokedCount,
  };
}

export interface EntryLogSummary {
  id: string;
  peopleEntered: number;
  entryTimestamp: string;
}

export interface RealtimeAttendanceRecord {
  id: string;
  uniqueCode: string;
  firstName: string;
  lastName: string;
  studentClass?: string;
  cardColor?: InvitationCardColor;
  eventDate?: string;
  eventTime?: string;
  maximumPeople: number;
  admittedCount: number;
  status: 'ACTIVE' | 'REVOKED';
  statusLabel: AttendanceStatusLabel;
  submissionCount: number;
  lastEntryAt: string | null;
  entries?: EntryLogSummary[];
}

export interface InsertedEntryPayload {
  id: string;
  invitation_id: string;
  unique_code?: string;
  first_name?: string;
  last_name?: string;
  student_class?: string;
  card_color?: string;
  event_date?: string;
  event_time?: string;
  people_entered: number;
  staff_id: string;
  entry_timestamp: string;
}

export function applyRealtimeEntryUpsert(
  prevRecords: RealtimeAttendanceRecord[],
  entry: InsertedEntryPayload
): {
  records: RealtimeAttendanceRecord[];
  stats: AttendanceStats;
} {
  const count = Number.isFinite(entry.people_entered) ? entry.people_entered : 0;
  const idx = prevRecords.findIndex((r) => r.id === entry.invitation_id);
  const nextState = getAdmissionState(2, count, 'ACTIVE');

  let nextRecords: RealtimeAttendanceRecord[];
  if (idx !== -1) {
    const existing = prevRecords[idx];
    const updatedRow: RealtimeAttendanceRecord = {
      ...existing,
      cardColor: entry.card_color ? normalizeCardColor(entry.card_color) : existing.cardColor,
      admittedCount: count,
      statusLabel: nextState.statusLabel,
      submissionCount: 1,
      lastEntryAt: entry.entry_timestamp || existing.lastEntryAt,
      entries: [
        {
          id: entry.id,
          peopleEntered: count,
          entryTimestamp: entry.entry_timestamp,
        },
      ],
    };
    nextRecords = prevRecords.slice();
    nextRecords[idx] = updatedRow;
  } else {
    const newRow: RealtimeAttendanceRecord = {
      id: entry.invitation_id,
      uniqueCode: entry.unique_code || 'UNKNOWN',
      firstName: entry.first_name || '',
      lastName: entry.last_name || '',
      studentClass: entry.student_class || '',
      cardColor: normalizeCardColor(entry.card_color),
      eventDate: entry.event_date || '',
      eventTime: entry.event_time || '',
      maximumPeople: 2,
      admittedCount: count,
      status: 'ACTIVE',
      statusLabel: nextState.statusLabel,
      submissionCount: 1,
      lastEntryAt: entry.entry_timestamp,
      entries: [
        {
          id: entry.id,
          peopleEntered: count,
          entryTimestamp: entry.entry_timestamp,
        },
      ],
    };
    nextRecords = [newRow, ...prevRecords];
  }

  const stats = computeAttendanceStats(
    nextRecords,
    nextRecords.map((r) => ({ peopleEntered: r.admittedCount }))
  );

  return { records: nextRecords, stats };
}

export function applyRealtimeEntryInsert(
  prevRecords: RealtimeAttendanceRecord[],
  prevStats: AttendanceStats,
  seenEntryIds: Set<string>,
  entry: InsertedEntryPayload
): {
  records: RealtimeAttendanceRecord[];
  stats: AttendanceStats;
  applied: boolean;
} {
  if (!entry?.id) {
    return { records: prevRecords, stats: prevStats, applied: false };
  }
  seenEntryIds.add(entry.id);
  const { records, stats } = applyRealtimeEntryUpsert(prevRecords, entry);
  return { records, stats, applied: true };
}

const WEEKDAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_LOOKUP: Record<string, number> = {
  jan: 0,
  january: 0,
  feb: 1,
  february: 1,
  mar: 2,
  march: 2,
  apr: 3,
  april: 3,
  may: 4,
  jun: 5,
  june: 5,
  jul: 6,
  july: 6,
  aug: 7,
  august: 7,
  sep: 8,
  sept: 8,
  september: 8,
  oct: 9,
  october: 9,
  nov: 10,
  november: 10,
  dec: 11,
  december: 11,
};

export interface ParsedEventDate {
  isoDate: string;
  weekday: string;
  formattedDate: string;
  typedWeekday: string | null;
  weekdayMatches: boolean;
}

function buildParsedEventDate(
  year: number,
  monthIndex: number,
  day: number,
  typedWeekday: string | null
): ParsedEventDate | null {
  if (!Number.isInteger(year) || !Number.isInteger(monthIndex) || !Number.isInteger(day)) {
    return null;
  }
  if (year < 1900 || year > 2100 || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
    return null;
  }
  const dateObj = new Date(year, monthIndex, day);
  if (
    dateObj.getFullYear() !== year ||
    dateObj.getMonth() !== monthIndex ||
    dateObj.getDate() !== day
  ) {
    return null;
  }
  const weekday = WEEKDAY_NAMES[dateObj.getDay()];
  const monthName = MONTH_NAMES[monthIndex];
  const mm = String(monthIndex + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  const isoDate = `${year}-${mm}-${dd}`;
  const formattedDate = `${weekday}, ${day} ${monthName} ${year}`;
  const weekdayMatches =
    !typedWeekday || typedWeekday.toLowerCase() === weekday.toLowerCase();

  return {
    isoDate,
    weekday,
    formattedDate,
    typedWeekday,
    weekdayMatches,
  };
}

export function formatIsoDateWithWeekday(isoDate: string): ParsedEventDate | null {
  const match = /^\s*(\d{4})-(\d{2})-(\d{2})\s*$/.exec(isoDate);
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  return buildParsedEventDate(year, monthIndex, day, null);
}

export function analyzeEventDateInput(raw: string, defaultYear = 2026): ParsedEventDate | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Check ISO YYYY-MM-DD directly
  const isoDirect = formatIsoDateWithWeekday(trimmed);
  if (isoDirect) return isoDirect;

  // Detect optional leading weekday (e.g. "Thursday, 24 December 2026" or "Tuesday 24th Dec")
  let typedWeekday: string | null = null;
  let rest = trimmed;
  const weekdayRegex =
    /^(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sun|Mon|Tue|Tues|Wed|Thu|Thur|Thurs|Fri|Sat)\b[\s,:-]*/i;
  const wdMatch = weekdayRegex.exec(rest);
  if (wdMatch) {
    const token = wdMatch[1].toLowerCase();
    const matchedFull = WEEKDAY_NAMES.find(
      (name) =>
        name.toLowerCase() === token ||
        name.toLowerCase().startsWith(token.slice(0, 3))
    );
    if (matchedFull) {
      typedWeekday = matchedFull;
      rest = rest.slice(wdMatch[0].length).trim();
    }
  }

  // Pattern 1: "24 December 2026", "24th December", "24 Dec, 2026"
  const dayFirst =
    /^(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([A-Za-z]+)(?:[\s,]+(\d{4}))?$/i.exec(rest);
  if (dayFirst) {
    const day = Number(dayFirst[1]);
    const monthIndex = MONTH_LOOKUP[dayFirst[2].toLowerCase()];
    const year = dayFirst[3] ? Number(dayFirst[3]) : defaultYear;
    if (monthIndex !== undefined) {
      return buildParsedEventDate(year, monthIndex, day, typedWeekday);
    }
  }

  // Pattern 2: "December 24, 2026", "Dec 24th", "December 24 2026"
  const monthFirst =
    /^([A-Za-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:[\s,]+(\d{4}))?$/i.exec(rest);
  if (monthFirst) {
    const monthIndex = MONTH_LOOKUP[monthFirst[1].toLowerCase()];
    const day = Number(monthFirst[2]);
    const year = monthFirst[3] ? Number(monthFirst[3]) : defaultYear;
    if (monthIndex !== undefined) {
      return buildParsedEventDate(year, monthIndex, day, typedWeekday);
    }
  }

  // Pattern 3: DD/MM/YYYY or DD-MM-YYYY
  const numeric = /^(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})$/.exec(rest);
  if (numeric) {
    const day = Number(numeric[1]);
    const monthIndex = Number(numeric[2]) - 1;
    const year = Number(numeric[3]);
    return buildParsedEventDate(year, monthIndex, day, typedWeekday);
  }

  return null;
}

export function normalizeDateColorSlots(
  rawInput?: string | DateColorSlotSchedule | null
): DateColorSlotSchedule {
  let parsedObj: unknown = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) return {};
    try {
      parsedObj = JSON.parse(trimmed);
    } catch {
      return {};
    }
  }
  if (!parsedObj || typeof parsedObj !== 'object' || Array.isArray(parsedObj)) {
    return {};
  }

  const out: DateColorSlotSchedule = {};
  for (const [rawDateKey, rawEntry] of Object.entries(parsedObj as Record<string, unknown>)) {
    const parsedDate = analyzeEventDateInput(rawDateKey);
    const isoDate = parsedDate?.isoDate;
    if (!isoDate || !rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) {
      continue;
    }
    const entryRec = rawEntry as Record<string, unknown>;
    const cleanEntry: DateColorSlotEntry = {};
    for (const color of ['green', 'red', 'blue'] as const) {
      const val = entryRec[color];
      if (typeof val === 'string') {
        const cleanTime = val.trim().replace(/\s+/g, ' ').slice(0, 120);
        if (cleanTime) {
          cleanEntry[color] = cleanTime;
        }
      }
    }
    if (cleanEntry.green || cleanEntry.red || cleanEntry.blue) {
      out[isoDate] = { ...(out[isoDate] || {}), ...cleanEntry };
    }
  }
  return out;
}

export function mergeDateColorSlots(
  savedInput?: string | DateColorSlotSchedule | null
): DateColorSlotSchedule {
  const merged: DateColorSlotSchedule = {};
  for (const [iso, entry] of Object.entries(DEFAULT_DATE_COLOR_SLOTS)) {
    merged[iso] = { ...entry };
  }
  const normalizedSaved = normalizeDateColorSlots(savedInput);
  for (const [iso, entry] of Object.entries(normalizedSaved)) {
    merged[iso] = { ...(merged[iso] || {}), ...entry };
  }
  return merged;
}

export function serializeDateColorSlots(schedule: DateColorSlotSchedule): string {
  const clean = normalizeDateColorSlots(schedule);
  return JSON.stringify(clean).slice(0, 4800);
}

export function resolveTimeSlotForDateAndColor(
  dateInput: string,
  cardColor?: InvitationCardColor | string | null,
  schedule: DateColorSlotSchedule = DEFAULT_DATE_COLOR_SLOTS
): string | null {
  const parsed = analyzeEventDateInput(dateInput);
  if (!parsed) return null;
  const color = normalizeCardColor(cardColor);
  const slot = schedule?.[parsed.isoDate]?.[color];
  const clean = typeof slot === 'string' ? slot.trim() : '';
  return clean || null;
}

export interface CsvRowValidationIssue {
  rowNumber: number;
  guestName: string;
  missingClass: boolean;
  missingSection: boolean;
  missingEmail: boolean;
  invalidEmail?: string;
  reason?: string;
}

export interface CsvImportValidationReport {
  totalParsedRows: number;
  completeRows: CsvGuestRow[];
  incompleteRows: CsvGuestRow[];
  completeCount: number;
  incompleteCount: number;
  missingClassCount: number;
  missingSectionCount: number;
  missingEmailCount: number;
  invalidEmailCount: number;
  parseErrorCount: number;
  missingColumns: Array<'Class' | 'Section' | 'Email'>;
  issues: CsvRowValidationIssue[];
  hasWarnings: boolean;
}

export function isCompleteCsvGuestRow(row: CsvGuestRow): boolean {
  const hasName = Boolean((row.firstName || '').trim());
  const hasClass = Boolean(
    (row.className || (!row.sectionName ? row.studentClass : '') || '').trim()
  );
  const hasSection = Boolean((row.sectionName || '').trim());
  const hasEmail = Boolean(row.email && isValidEmailAddress(row.email));
  return hasName && hasClass && hasSection && hasEmail;
}

export function validateCsvGuestImport(
  csvText: string,
  parsedInput?: { valid: CsvGuestRow[]; errors: CsvParseError[] }
): CsvImportValidationReport {
  const parsed = parsedInput || parseCsvGuestRows(csvText);
  const clean = csvText.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/);

  let headerDetected = false;
  let hasClassCol = false;
  let hasSectionCol = false;
  let hasEmailCol = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const cells = splitCsvLine(trimmed).map((c) => c.toLowerCase().trim());
    const hasNameHeader = cells.some((c) =>
      /^(?:first[\s_-]*name|student[\s_-]*first[\s_-]*name|full[\s_-]*name|student[\s_-]*name|child[\s_-]*name|name|guest[\s_-]*name|student)$/.test(
        c
      )
    );
    if (hasNameHeader) {
      headerDetected = true;
      hasClassCol = cells.some((c) =>
        /^(?:class|student[\s_-]*class|class[\s_-]*name|grade|std|standard)$/.test(c)
      );
      hasSectionCol = cells.some((c) =>
        /^(?:section|sec|div|division|class[\s_-]*section)$/.test(c)
      );
      hasEmailCol = cells.some((c) =>
        /^(?:email|e-mail|email[\s_-]*address|mail|parent[\s_-]*email|guardian[\s_-]*email)$/.test(c)
      );
    }
    break;
  }

  const completeRows: CsvGuestRow[] = [];
  const incompleteRows: CsvGuestRow[] = [];
  const issues: CsvRowValidationIssue[] = [];
  let missingClassCount = 0;
  let missingSectionCount = 0;
  let missingEmailCount = 0;
  let invalidEmailCount = 0;

  for (const row of parsed.valid) {
    const missingClass = !(
      (row.className || (!row.sectionName ? row.studentClass : '') || '').trim()
    );
    const missingSection = !((row.sectionName || '').trim());
    const missingEmail = !(row.email && isValidEmailAddress(row.email));

    if (missingClass) missingClassCount++;
    if (missingSection) missingSectionCount++;
    if (missingEmail) missingEmailCount++;

    if (missingClass || missingSection || missingEmail) {
      incompleteRows.push(row);
      const missingParts = [
        ...(missingClass ? ['Class'] : []),
        ...(missingSection ? ['Section'] : []),
        ...(missingEmail ? ['Email'] : []),
      ];
      issues.push({
        rowNumber: row.rowNumber,
        guestName:
          [row.firstName, row.lastName].filter(Boolean).join(' ').trim() || `Row ${row.rowNumber}`,
        missingClass,
        missingSection,
        missingEmail,
        reason: `Missing ${missingParts.join(', ')}`,
      });
    } else {
      completeRows.push(row);
    }
  }

  for (const err of parsed.errors) {
    const invalidMatch = /^Invalid email address:\s*(.+)$/i.exec(err.reason);
    if (invalidMatch) {
      invalidEmailCount++;
    }
    issues.push({
      rowNumber: err.rowNumber,
      guestName: `Row ${err.rowNumber}`,
      missingClass: false,
      missingSection: false,
      missingEmail: Boolean(invalidMatch),
      ...(invalidMatch ? { invalidEmail: invalidMatch[1].trim() } : {}),
      reason: err.reason,
    });
  }

  issues.sort((a, b) => a.rowNumber - b.rowNumber);

  const missingColumns: Array<'Class' | 'Section' | 'Email'> = [];
  if (headerDetected) {
    if (!hasClassCol) missingColumns.push('Class');
    if (!hasSectionCol && missingSectionCount > 0) missingColumns.push('Section');
    if (!hasEmailCol) missingColumns.push('Email');
  }

  const parseErrorCount = parsed.errors.length;
  const hasWarnings =
    incompleteRows.length > 0 ||
    parseErrorCount > 0 ||
    missingColumns.length > 0 ||
    parsed.valid.length === 0;

  return {
    totalParsedRows: parsed.valid.length,
    completeRows,
    incompleteRows,
    completeCount: completeRows.length,
    incompleteCount: incompleteRows.length,
    missingClassCount,
    missingSectionCount,
    missingEmailCount,
    invalidEmailCount,
    parseErrorCount,
    missingColumns,
    issues,
    hasWarnings,
  };
}

export function formatEntryDatePart(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatEntryTimePart(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  });
}

export interface ColorAttendanceCount {
  color: InvitationCardColor;
  label: string;
  enteredGuests: number;
  peopleEntered: number;
  totalInvited: number;
}

export function computeColorAttendanceBreakdown(
  records: Array<{
    cardColor?: string | null;
    admittedCount: number;
    status?: string;
  }>
): Record<InvitationCardColor, ColorAttendanceCount> {
  const makeInitial = (color: InvitationCardColor): ColorAttendanceCount => ({
    color,
    label: INVITATION_CARD_PALETTES[color].label,
    enteredGuests: 0,
    peopleEntered: 0,
    totalInvited: 0,
  });

  const summary: Record<InvitationCardColor, ColorAttendanceCount> = {
    green: makeInitial('green'),
    red: makeInitial('red'),
    blue: makeInitial('blue'),
  };

  for (const rec of records) {
    const color = normalizeCardColor(rec.cardColor);
    const bucket = summary[color];
    if (rec.status !== 'REVOKED') {
      bucket.totalInvited += 1;
    }
    const count = Number.isFinite(rec.admittedCount) ? Math.max(0, rec.admittedCount) : 0;
    if (count > 0) {
      bucket.enteredGuests += 1;
      bucket.peopleEntered += count;
    }
  }

  return summary;
}

export function formatAttendanceCsv(
  records: Array<{
    firstName: string;
    lastName: string;
    uniqueCode: string;
    cardColor?: InvitationCardColor;
    admittedCount: number;
    lastEntryAt: string | null;
  }>,
  totalPeopleAdmitted: number
): string {
  const header = 'Serial No.,Guest Name,Unique ID,Card Color,People Entered,Date,Entry Time';
  const rows = records.map((rec, idx) => {
    const guestName = [rec.firstName, rec.lastName].filter(Boolean).join(' ').replace(/"/g, '""');
    const colorLabel = getInvitationCardPalette(rec.cardColor).label;
    const dateStr = rec.lastEntryAt ? formatEntryDatePart(rec.lastEntryAt) : '';
    const timeStr = rec.lastEntryAt ? formatEntryTimePart(rec.lastEntryAt) : '';
    return `${idx + 1},"${guestName}","${rec.uniqueCode}","${colorLabel}",${rec.admittedCount},"${dateStr}","${timeStr}"`;
  });
  rows.push(`"","TOTAL PEOPLE WHO ENTERED","","",${totalPeopleAdmitted},"",""`);
  return [header, ...rows].join('\n');
}

export type InvitationStatusFilter = 'ALL' | 'ACTIVE' | 'REVOKED';
export type InvitationRecipientFilter = 'ALL' | RecipientType;
export type InvitationEmailFilter = 'ALL' | 'EMAILED' | 'NOT_EMAILED' | 'NO_EMAIL';

export interface FilterableInvitation {
  firstName: string;
  lastName: string;
  uniqueCode: string;
  guestEmail?: string;
  studentClass?: string;
  cardColor?: InvitationCardColor;
  eventDate?: string;
  status: 'ACTIVE' | 'REVOKED';
  recipientType: RecipientType;
  emailedAt?: string | null;
}

export function filterInvitationsList<T extends FilterableInvitation>(
  invitations: T[],
  options: {
    searchQuery?: string;
    statusFilter?: InvitationStatusFilter;
    recipientFilter?: InvitationRecipientFilter;
    emailFilter?: InvitationEmailFilter;
  }
): T[] {
  const q = (options.searchQuery || '').trim().toLowerCase();
  const statusFilter = options.statusFilter || 'ALL';
  const recipientFilter = options.recipientFilter || 'ALL';
  const emailFilter = options.emailFilter || 'ALL';

  return invitations.filter((inv) => {
    if (statusFilter !== 'ALL' && inv.status !== statusFilter) {
      return false;
    }
    if (recipientFilter !== 'ALL' && inv.recipientType !== recipientFilter) {
      return false;
    }
    const cleanEmail = (inv.guestEmail || '').trim();
    if (emailFilter === 'EMAILED' && !inv.emailedAt) {
      return false;
    }
    if (emailFilter === 'NOT_EMAILED' && (!cleanEmail || Boolean(inv.emailedAt))) {
      return false;
    }
    if (emailFilter === 'NO_EMAIL' && Boolean(cleanEmail)) {
      return false;
    }
    if (!q) return true;

    const fullName = `${inv.firstName} ${inv.lastName}`.trim().toLowerCase();
    const reversedName = `${inv.lastName} ${inv.firstName}`.trim().toLowerCase();
    return (
      fullName.includes(q) ||
      reversedName.includes(q) ||
      inv.uniqueCode.toLowerCase().includes(q) ||
      cleanEmail.toLowerCase().includes(q) ||
      (inv.studentClass || '').toLowerCase().includes(q) ||
      (inv.eventDate || '').toLowerCase().includes(q)
    );
  });
}

export type AttendancePeopleFilter =
  | 'ALL'
  | 'ENTERED'
  | '1'
  | '2'
  | 'NOT_CHECKED_IN'
  | 'REVOKED';

export type AttendanceColorFilter = 'ALL' | InvitationCardColor;

export function filterAttendanceRecords<T extends RealtimeAttendanceRecord>(
  records: T[],
  options: {
    searchQuery?: string;
    peopleFilter?: AttendancePeopleFilter;
    colorFilter?: AttendanceColorFilter;
  }
): T[] {
  const q = (options.searchQuery || '').trim().toLowerCase();
  const peopleFilter = options.peopleFilter || 'ALL';
  const colorFilter = options.colorFilter || 'ALL';

  return records.filter((rec) => {
    const recColor = normalizeCardColor(rec.cardColor);
    if (colorFilter !== 'ALL' && recColor !== colorFilter) return false;

    if (peopleFilter === '1' && rec.admittedCount !== 1) return false;
    if (peopleFilter === '2' && rec.admittedCount !== 2) return false;
    if (peopleFilter === 'NOT_CHECKED_IN' && !(rec.status === 'ACTIVE' && rec.admittedCount === 0)) {
      return false;
    }
    if (peopleFilter === 'REVOKED' && rec.status !== 'REVOKED') return false;
    // In default ENTERED view without a search term, show only checked-in guests;
    // when searching by name/ID, include all guests so admins can verify check-in status.
    if (peopleFilter === 'ENTERED' && !q && rec.admittedCount <= 0) return false;

    if (!q) return true;

    const fullName = `${rec.firstName} ${rec.lastName}`.trim().toLowerCase();
    const reversedName = `${rec.lastName} ${rec.firstName}`.trim().toLowerCase();
    const colorLabel = getInvitationCardPalette(recColor).label.toLowerCase();
    return (
      fullName.includes(q) ||
      reversedName.includes(q) ||
      rec.uniqueCode.toLowerCase().includes(q) ||
      (rec.studentClass || '').toLowerCase().includes(q) ||
      colorLabel === q ||
      colorLabel.includes(q)
    );
  });
}

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function encodeBase64UrlUtf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  return bytesToBase64(bytes)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function encodeRfc2047Subject(subject: string): string {
  const bytes = new TextEncoder().encode(subject);
  return `=?UTF-8?B?${bytesToBase64(bytes)}?=`;
}

function formatFromHeader(fromEmail?: string, senderName?: string): string {
  const cleanEmail = (fromEmail || '').trim();
  const cleanName = (senderName || '').replace(/[\r\n"]/g, '').trim();
  if (!cleanEmail) return '';
  if (!cleanName) return cleanEmail;
  if (/^[\x20-\x7E]+$/.test(cleanName)) {
    return `"${cleanName}" <${cleanEmail}>`;
  }
  return `${encodeRfc2047Subject(cleanName)} <${cleanEmail}>`;
}

export interface GmailInlineImage {
  cid: string;
  filename: string;
  mimeType: string;
  base64: string;
}

export function buildGmailRawMessage(params: {
  to: string;
  from?: string;
  senderName?: string;
  replyTo?: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  inlineImages?: GmailInlineImage[];
  attachmentFilename?: string;
  attachmentBase64?: string;
  attachmentMimeType?: string;
}): string {
  const rand = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const mixedBoundary = `zephyr_mixed_${rand}`;
  const relatedBoundary = `zephyr_rel_${rand}`;
  const altBoundary = `zephyr_alt_${rand}`;

  const headers: string[] = [];
  const fromHeader = formatFromHeader(params.from, params.senderName);
  if (fromHeader) headers.push(`From: ${fromHeader}`);
  if (params.replyTo && params.replyTo.trim()) {
    headers.push(`Reply-To: ${params.replyTo.trim()}`);
  }
  headers.push(`To: ${params.to}`);
  headers.push(`Subject: ${encodeRfc2047Subject(params.subject)}`);
  headers.push('MIME-Version: 1.0');

  const normalizedText = params.textBody.replace(/\r?\n/g, '\r\n');
  const normalizedHtml = params.htmlBody.replace(/\r?\n/g, '\r\n');
  const inlineImages = params.inlineImages?.filter((img) => img.cid && img.base64) || [];

  const altPartLines = [
    `--${altBoundary}`,
    'Content-Type: text/plain; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    normalizedText,
    '',
    `--${altBoundary}`,
    'Content-Type: text/html; charset="UTF-8"',
    'Content-Transfer-Encoding: 8bit',
    '',
    normalizedHtml,
    '',
    `--${altBoundary}--`,
  ];

function wrapBase64Lines(base64: string): string {
  if (base64.length <= 76) return base64;
  const lines: string[] = [];
  for (let i = 0; i < base64.length; i += 76) {
    lines.push(base64.slice(i, i + 76));
  }
  return lines.join('\r\n');
}

  const relatedBodyLines =
    inlineImages.length > 0
      ? [
          `--${relatedBoundary}`,
          `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
          '',
          ...altPartLines,
          ...inlineImages.flatMap((img) => [
            '',
            `--${relatedBoundary}`,
            `Content-Type: ${img.mimeType}; name="${img.filename}"`,
            `Content-ID: <${img.cid}>`,
            `Content-Disposition: inline; filename="${img.filename}"`,
            'Content-Transfer-Encoding: base64',
            '',
            wrapBase64Lines(img.base64),
          ]),
          '',
          `--${relatedBoundary}--`,
        ]
      : null;

  if (params.attachmentBase64 && params.attachmentFilename) {
    headers.push(`Content-Type: multipart/mixed; boundary="${mixedBoundary}"`);
    const wrappedAttachment = wrapBase64Lines(params.attachmentBase64);
    const mimeType = params.attachmentMimeType || 'application/pdf';
    const rawEmail = [
      ...headers,
      '',
      `--${mixedBoundary}`,
      relatedBodyLines
        ? `Content-Type: multipart/related; type="multipart/alternative"; boundary="${relatedBoundary}"`
        : `Content-Type: multipart/alternative; boundary="${altBoundary}"`,
      '',
      ...(relatedBodyLines || altPartLines),
      '',
      `--${mixedBoundary}`,
      `Content-Type: ${mimeType}; name="${params.attachmentFilename}"`,
      `Content-Disposition: attachment; filename="${params.attachmentFilename}"`,
      'Content-Transfer-Encoding: base64',
      '',
      wrappedAttachment,
      '',
      `--${mixedBoundary}--`,
    ].join('\r\n');
    return encodeBase64UrlUtf8(rawEmail);
  }

  if (relatedBodyLines) {
    headers.push(
      `Content-Type: multipart/related; type="multipart/alternative"; boundary="${relatedBoundary}"`
    );
    const rawEmail = [...headers, '', ...relatedBodyLines].join('\r\n');
    return encodeBase64UrlUtf8(rawEmail);
  }

  headers.push(`Content-Type: multipart/alternative; boundary="${altBoundary}"`);
  const rawEmail = [...headers, '', ...altPartLines].join('\r\n');
  return encodeBase64UrlUtf8(rawEmail);
}

export function hasRequiredGmailScope(scopeString: string | undefined | null, requiredScope: string): boolean {
  if (!scopeString || !requiredScope) return false;
  const scopes = scopeString
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  return scopes.includes(requiredScope) || scopes.includes('https://mail.google.com/');
}

export function parseGoogleTokenInfoResponse(
  payload: { scope?: string; email?: string; expires_in?: string | number } | null | undefined,
  requiredScope: string
): { hasRequiredScope: boolean; email: string | null; expiresInSeconds: number } {
  const scopeStr = typeof payload?.scope === 'string' ? payload.scope : '';
  const emailRaw = typeof payload?.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const expiresRaw = Number(payload?.expires_in);
  const expiresInSeconds =
    Number.isFinite(expiresRaw) && expiresRaw > 0 ? Math.floor(expiresRaw) : 3500;
  return {
    hasRequiredScope: hasRequiredGmailScope(scopeStr, requiredScope),
    email: emailRaw || null,
    expiresInSeconds,
  };
}

export async function runConcurrentTasks<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T, index: number) => Promise<R>,
  options?: {
    shouldStop?: () => boolean;
    onItemDone?: (index: number, result: R, doneCount: number, total: number) => void;
  }
): Promise<Array<R | undefined>> {
  const total = items.length;
  const results: Array<R | undefined> = new Array(total);
  if (total === 0) return results;

  const limit = Math.max(1, Math.min(Math.floor(concurrency) || 1, total));
  let nextIndex = 0;
  let doneCount = 0;

  const runWorker = async () => {
    while (true) {
      if (options?.shouldStop?.()) return;
      const idx = nextIndex++;
      if (idx >= total) return;

      const result = await worker(items[idx], idx);
      results[idx] = result;
      doneCount++;
      options?.onItemDone?.(idx, result, doneCount, total);
    }
  };

  await Promise.all(Array.from({ length: limit }, () => runWorker()));
  return results;
}

export type InvitationTaskSource = 'single' | 'bulk' | 'csv';

export interface InvitationSendTask {
  id: string;
  source: InvitationTaskSource;
  label: string;
  invitationIds: string[];
  createdAt: string;
}

export function createInvitationSendTask(
  source: InvitationTaskSource,
  label: string,
  createdInvitations: ReadonlyArray<{ id: string }>,
  createdAt = new Date().toISOString()
): InvitationSendTask | null {
  const uniqueIds: string[] = [];
  const seen = new Set<string>();
  for (const inv of createdInvitations) {
    const id = String(inv?.id || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    uniqueIds.push(id);
  }
  if (uniqueIds.length === 0) return null;

  return {
    id: `task_${source}_${Date.now()}_${uniqueIds.length}`,
    source,
    label: label.trim() || (uniqueIds.length === 1 ? 'Single Invitation' : 'Generated Batch'),
    invitationIds: uniqueIds,
    createdAt,
  };
}

export function resolveScopedTaskInvitations<
  T extends {
    id: string;
    status: 'ACTIVE' | 'REVOKED';
    guestEmail?: string;
    emailedAt?: string | null;
  }
>(
  allInvitations: readonly T[],
  task: InvitationSendTask | null
): {
  taskInvitations: T[];
  emailable: T[];
  unsentEmailable: T[];
  alreadySentCount: number;
} {
  if (!task || task.invitationIds.length === 0) {
    return {
      taskInvitations: [],
      emailable: [],
      unsentEmailable: [],
      alreadySentCount: 0,
    };
  }

  const allowedIds = new Set(task.invitationIds);
  const taskInvitations = allInvitations.filter((inv) => allowedIds.has(inv.id));
  const emailable = taskInvitations.filter(
    (inv) => inv.status === 'ACTIVE' && isValidEmailAddress(inv.guestEmail || '')
  );
  const unsentEmailable = emailable.filter((inv) => !inv.emailedAt);
  return {
    taskInvitations,
    emailable,
    unsentEmailable,
    alreadySentCount: emailable.length - unsentEmailable.length,
  };
}

