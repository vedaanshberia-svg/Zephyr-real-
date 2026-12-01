export type InvitationStatus = 'ACTIVE' | 'REVOKED';
export type AttendanceStatusLabel = 'Unused' | 'Partial' | 'Complete' | 'Revoked';
export type QrLinkMode = 'checkin' | 'mailto';
export type RecipientType = 'parent' | 'teacher' | 'general';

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
  rowNumber: number;
}

export interface CsvParseError {
  rowNumber: number;
  raw: string;
  reason: string;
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

    const { namePart, email } = extractEmailFromLine(cleanedLine);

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

    valid.push({
      firstName,
      lastName,
      ...(email ? { email } : {}),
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

  for (let idx = 0; idx < lines.length; idx++) {
    const raw = lines[idx];
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const cells = splitCsvLine(trimmed);

    if (!headerDetected && valid.length === 0 && errors.length === 0) {
      const lowerCells = cells.map((c) => c.toLowerCase().trim());
      const fIdx = lowerCells.findIndex((c) => /^first[\s_-]*name$/.test(c));
      const lIdx = lowerCells.findIndex((c) => /^last[\s_-]*name$/.test(c));
      const nIdx = lowerCells.findIndex((c) => /^(?:full[\s_-]*name|name|guest[\s_-]*name)$/.test(c));
      const eIdx = lowerCells.findIndex((c) => /^(?:email|e-mail|email[\s_-]*address)$/.test(c));
      const cIdx = lowerCells.findIndex((c) => /^(?:class|grade|section)$/.test(c));

      if (fIdx !== -1 || nIdx !== -1) {
        headerDetected = true;
        nameIdx = nIdx;
        firstIdx = fIdx !== -1 ? fIdx : 0;
        lastIdx = lIdx;
        emailIdx = eIdx;
        classIdx = cIdx;
        continue;
      }
    }

    // Headered "Name, Email" mode
    if (headerDetected && nameIdx !== -1) {
      const fullName = (cells[nameIdx] ?? '').trim();
      const rawEmail = emailIdx !== -1 ? (cells[emailIdx] ?? '').trim() : '';
      const rawClass = classIdx !== -1 ? (cells[classIdx] ?? '').trim() : '';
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
      valid.push({
        firstName,
        lastName,
        ...(rawEmail ? { email: normalizeGuestEmail(rawEmail) } : {}),
        ...(rawClass ? { studentClass: rawClass.replace(/\s+/g, ' ') } : {}),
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
      valid.push({
        firstName: colFirst.replace(/\s+/g, ' '),
        lastName: colLast.replace(/\s+/g, ' '),
        ...(rawEmail ? { email: normalizeGuestEmail(rawEmail) } : {}),
        ...(rawClass ? { studentClass: rawClass.replace(/\s+/g, ' ') } : {}),
        rowNumber: idx + 1,
      });
      continue;
    }

    // Headerless fallback: detect 2-col "Name, Email" or 3-col "First, Last, Email"
    const col0 = (cells[0] ?? '').trim();
    const col1 = (cells[1] ?? '').trim();
    const col2 = (cells[2] ?? '').trim();

    if (cells.length === 2 && col0 && isValidEmailAddress(col1)) {
      const { firstName, lastName } = splitFullName(col0);
      if (sanitizeNameSegment(firstName)) {
        valid.push({
          firstName,
          lastName,
          email: normalizeGuestEmail(col1),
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

    const email = isValidEmailAddress(col2) ? normalizeGuestEmail(col2) : undefined;
    const studentClass = !email && col2 ? col2.replace(/\s+/g, ' ') : undefined;

    valid.push({
      firstName: col0.replace(/\s+/g, ' '),
      lastName: col1.replace(/\s+/g, ' '),
      ...(email ? { email } : {}),
      ...(studentClass ? { studentClass } : {}),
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

export function formatAttendanceCsv(
  records: Array<{
    firstName: string;
    lastName: string;
    uniqueCode: string;
    admittedCount: number;
    lastEntryAt: string | null;
  }>,
  totalPeopleAdmitted: number
): string {
  const header = 'Serial No.,Guest Name,Unique ID,People Entered,Date,Entry Time';
  const rows = records.map((rec, idx) => {
    const guestName = [rec.firstName, rec.lastName].filter(Boolean).join(' ').replace(/"/g, '""');
    const dateStr = rec.lastEntryAt ? formatEntryDatePart(rec.lastEntryAt) : '';
    const timeStr = rec.lastEntryAt ? formatEntryTimePart(rec.lastEntryAt) : '';
    return `${idx + 1},"${guestName}","${rec.uniqueCode}",${rec.admittedCount},"${dateStr}","${timeStr}"`;
  });
  rows.push(`"","TOTAL PEOPLE WHO ENTERED","",${totalPeopleAdmitted},"",""`);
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

export function filterAttendanceRecords<T extends RealtimeAttendanceRecord>(
  records: T[],
  options: {
    searchQuery?: string;
    peopleFilter?: AttendancePeopleFilter;
  }
): T[] {
  const q = (options.searchQuery || '').trim().toLowerCase();
  const peopleFilter = options.peopleFilter || 'ALL';

  return records.filter((rec) => {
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
    return (
      fullName.includes(q) ||
      reversedName.includes(q) ||
      rec.uniqueCode.toLowerCase().includes(q)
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
