import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeEventDateInput,
  applyRealtimeEntryInsert,
  buildCheckinUrl,
  buildEmailQrUri,
  computeAttendanceStats,
  formatIsoDateWithWeekday,
  formatUniqueInvitationCode,
  getAdmissionState,
  isValidEmailAddress,
  normalizeCheckinUrlForBrowser,
  normalizePublicOrigin,
  parseBulkNameLines,
  parseCsvGuestRows,
  RealtimeAttendanceRecord,
  resolveInvitationQrTarget,
  resolvePublicCheckinBaseUrl,
  sanitizeNameSegment,
  validateAdmissionRequest,
} from './zephyrLogic';

test('sanitizeNameSegment converts spaces and unsupported chars to uppercase underscores', () => {
  assert.equal(sanitizeNameSegment('  Vedaansh   Beria! '), 'VEDAANSH_BERIA');
  assert.equal(sanitizeNameSegment("O'Connor-Das"), 'O_CONNOR_DAS');
  assert.equal(sanitizeNameSegment('José'), 'JOSE');
});

test('formatUniqueInvitationCode produces expected ZEPHYR_26 format', () => {
  assert.equal(
    formatUniqueInvitationCode('Vedaansh', 'Beria', 'A7K9Q2'),
    'ZEPHYR_26_VEDAANSH_BERIA_A7K9Q2'
  );
  const auto = formatUniqueInvitationCode('Aarav', 'Mehta');
  assert.match(auto, /^ZEPHYR_26_AARAV_MEHTA_[A-Z0-9]{6}$/);
  assert.notEqual(
    formatUniqueInvitationCode('Aarav', 'Mehta'),
    formatUniqueInvitationCode('Aarav', 'Mehta')
  );
});

test('buildCheckinUrl encodes unique code and token safely', () => {
  const url = buildCheckinUrl(
    'https://entry.zephyr2026.com/',
    'ZEPHYR_26_VEDAANSH_BERIA_A7K9Q2',
    'tok_123+abc'
  );
  assert.equal(
    url,
    'https://entry.zephyr2026.com/check-in/ZEPHYR_26_VEDAANSH_BERIA_A7K9Q2?token=tok_123%2Babc'
  );
});

test('parseCsvGuestRows handles header, BOM, quotes, and invalid rows', () => {
  const csv = [
    '\uFEFFFirst Name, Last Name',
    'Vedaansh, Beria',
    '"Aarav, Jr.", Mehta',
    'InvalidOnlyFirst',
    'Diya, Sharma',
  ].join('\n');
  const result = parseCsvGuestRows(csv);
  assert.equal(result.valid.length, 3);
  assert.equal(result.errors.length, 1);
  assert.equal(result.valid[0].firstName, 'Vedaansh');
  assert.equal(result.valid[1].firstName, 'Aarav, Jr.');
  assert.equal(result.errors[0].rowNumber, 4);
});

test('admission state machine allows updating between 1 and 2 and caps at 2', () => {
  assert.deepEqual(getAdmissionState(2, 0, 'ACTIVE').allowedChoices, [1, 2]);
  assert.deepEqual(getAdmissionState(2, 1, 'ACTIVE').allowedChoices, [1, 2]);
  assert.deepEqual(getAdmissionState(2, 2, 'ACTIVE').allowedChoices, [1, 2]);
  assert.equal(getAdmissionState(2, 2, 'ACTIVE').isFull, true);

  assert.equal(validateAdmissionRequest(2, 1, 'ACTIVE', 2).ok, true);
  assert.equal(validateAdmissionRequest(2, 2, 'ACTIVE', 1).ok, true);
  assert.equal(validateAdmissionRequest(2, 0, 'ACTIVE', 3).ok, false);
  assert.equal(validateAdmissionRequest(2, 0, 'REVOKED', 1).ok, false);
});

test('computeAttendanceStats sums entry_records transactions rather than counting invitations', () => {
  const stats = computeAttendanceStats(
    [
      { admittedCount: 2, maximumPeople: 2, status: 'ACTIVE' },
      { admittedCount: 1, maximumPeople: 2, status: 'ACTIVE' },
      { admittedCount: 0, maximumPeople: 2, status: 'ACTIVE' },
      { admittedCount: 0, maximumPeople: 2, status: 'REVOKED' },
    ],
    [{ peopleEntered: 2 }, { peopleEntered: 1 }]
  );
  assert.equal(stats.totalInvitations, 4);
  assert.equal(stats.totalPeopleAdmitted, 3);
  assert.equal(stats.fullCount, 1);
  assert.equal(stats.partialCount, 1);
  assert.equal(stats.noEntryCount, 1);
  assert.equal(stats.revokedCount, 1);
});

test('applyRealtimeEntryInsert inserts new Unique ID and updates existing Unique ID in place without duplicating', () => {
  const initialRecords: RealtimeAttendanceRecord[] = [];
  const initialStats = {
    totalInvitations: 0,
    totalPeopleAdmitted: 0,
    noEntryCount: 0,
    partialCount: 0,
    fullCount: 0,
    revokedCount: 0,
  };
  const seen = new Set<string>();

  const first = applyRealtimeEntryInsert(initialRecords, initialStats, seen, {
    id: 'entry-1',
    invitation_id: 'inv-1',
    unique_code: 'ZEPHYR_26_VEDAANSH_BERIA_A7K9Q2',
    first_name: 'Vedaansh',
    last_name: 'Beria',
    people_entered: 1,
    staff_id: 'DESK_STAFF',
    entry_timestamp: '2026-12-23T08:15:00.000Z',
  });
  assert.equal(first.applied, true);
  assert.equal(first.records.length, 1);
  assert.equal(first.records[0].admittedCount, 1);
  assert.equal(first.records[0].statusLabel, 'Partial');
  assert.equal(first.stats.totalPeopleAdmitted, 1);

  // Re-scanning the exact same Unique ID and changing 1 -> 2 must update the single row, not add a second row
  const updated = applyRealtimeEntryInsert(first.records, first.stats, seen, {
    id: 'entry-1',
    invitation_id: 'inv-1',
    unique_code: 'ZEPHYR_26_VEDAANSH_BERIA_A7K9Q2',
    first_name: 'Vedaansh',
    last_name: 'Beria',
    people_entered: 2,
    staff_id: 'DESK_STAFF',
    entry_timestamp: '2026-12-23T08:30:00.000Z',
  });
  assert.equal(updated.applied, true);
  assert.equal(updated.records.length, 1);
  assert.equal(updated.records[0].admittedCount, 2);
  assert.equal(updated.records[0].statusLabel, 'Complete');
  assert.equal(updated.stats.totalPeopleAdmitted, 2);
  assert.equal(updated.records[0].lastEntryAt, '2026-12-23T08:30:00.000Z');
});

test('parseCsvGuestRows supports optional third Class column', () => {
  const csv = [
    'First Name, Last Name, Class',
    'Vedaansh, Beria, Class 8A',
    'Diya, Sharma',
  ].join('\n');
  const result = parseCsvGuestRows(csv);
  assert.equal(result.valid.length, 2);
  assert.equal(result.valid[0].studentClass, 'Class 8A');
  assert.equal(result.valid[1].studentClass, undefined);
});

test('date helpers compute exact day of week from calendar ISO dates and natural text', () => {
  const dec23 = formatIsoDateWithWeekday('2026-12-23');
  assert.equal(dec23?.weekday, 'Wednesday');
  assert.equal(dec23?.formattedDate, 'Wednesday, 23 December 2026');

  const dec24 = formatIsoDateWithWeekday('2026-12-24');
  assert.equal(dec24?.weekday, 'Thursday');
  assert.equal(dec24?.formattedDate, 'Thursday, 24 December 2026');

  const natural = analyzeEventDateInput('24th December');
  assert.equal(natural?.isoDate, '2026-12-24');
  assert.equal(natural?.weekday, 'Thursday');
  assert.equal(natural?.formattedDate, 'Thursday, 24 December 2026');
  assert.equal(natural?.typedWeekday, null);
  assert.equal(natural?.weekdayMatches, true);

  const mismatched = analyzeEventDateInput('Tuesday, 24 December 2026');
  assert.equal(mismatched?.isoDate, '2026-12-24');
  assert.equal(mismatched?.weekday, 'Thursday');
  assert.equal(mismatched?.typedWeekday, 'Tuesday');
  assert.equal(mismatched?.weekdayMatches, false);

  assert.equal(analyzeEventDateInput('31 February 2026'), null);
});

test('parseBulkNameLines parses multi-line typed names, numbered lines, commas, and single names', () => {
  const input = [
    'Vedaansh Beria',
    '1. Aarav Kumar Sharma',
    '- Diya, Nair',
    'Rohan',
    '   ',
    '***',
  ].join('\n');

  const result = parseBulkNameLines(input);
  assert.equal(result.valid.length, 4);
  assert.equal(result.errors.length, 1);
  assert.deepEqual(
    result.valid.map((r) => [r.firstName, r.lastName]),
    [
      ['Vedaansh', 'Beria'],
      ['Aarav', 'Kumar Sharma'],
      ['Diya', 'Nair'],
      ['Rohan', ''],
    ]
  );
  assert.equal(
    formatUniqueInvitationCode('Rohan', '', 'K9M2P4'),
    'ZEPHYR_26_ROHAN_K9M2P4'
  );
});

test('public QR URL helpers rewrite ais-dev to ais-pre, force https on non-local hosts, and replace localhost with published origin', () => {
  assert.equal(
    normalizePublicOrigin('http://ais-dev-abc-123.asia-east1.run.app/'),
    'https://ais-pre-abc-123.asia-east1.run.app'
  );
  assert.equal(
    normalizePublicOrigin('http://zephyr-app.a.run.app'),
    'https://zephyr-app.a.run.app'
  );

  // Behind nginx on localhost, server falls back to envAppUrl rewritten to ais-pre
  const localFallback = resolvePublicCheckinBaseUrl({
    requestOrigin: 'http://localhost:3000',
    envAppUrl: 'https://ais-dev-abc-123.asia-east1.run.app',
  });
  assert.equal(localFallback.checkinBaseUrl, 'https://ais-pre-abc-123.asia-east1.run.app');

  // When running on a published Cloud Run domain, clientOrigin/requestOrigin takes priority with https
  const published = resolvePublicCheckinBaseUrl({
    requestOrigin: 'http://zephyr-2026-pub.a.run.app',
    envAppUrl: 'https://ais-dev-abc-123.asia-east1.run.app',
  });
  assert.equal(published.checkinBaseUrl, 'https://zephyr-2026-pub.a.run.app');

  // Browser normalization rewrites stale localhost or ais-dev QR URLs to the active published browser origin
  assert.equal(
    normalizeCheckinUrlForBrowser(
      'http://localhost:3000/check-in/ZEPHYR_26_A_B_123456?token=tok123',
      'https://zephyr-2026-pub.a.run.app'
    ),
    'https://zephyr-2026-pub.a.run.app/check-in/ZEPHYR_26_A_B_123456?token=tok123'
  );
  assert.equal(
    normalizeCheckinUrlForBrowser('mailto:aarav@example.com', 'https://zephyr-2026-pub.a.run.app'),
    'mailto:aarav@example.com'
  );
});

test('parseBulkNameLines and parseCsvGuestRows extract Name + Email pairs and resolve mailto QR URIs', () => {
  const bulkInput = [
    'Name, Email',
    'Aarav Sharma, Aarav.Sharma@Example.com',
    'Diya Nair\tdiya.nair@school.org',
    'Rohan Kulkarni <rohan@kulkarni.in>',
    'Ananya Iyer ananya@iyer.co',
    'kabir@mehta.org, Kabir Mehta',
    'Vikram',
  ].join('\n');

  const parsed = parseBulkNameLines(bulkInput);
  assert.equal(parsed.valid.length, 6);
  assert.deepEqual(
    parsed.valid.map((r) => [r.firstName, r.lastName, r.email || '']),
    [
      ['Aarav', 'Sharma', 'aarav.sharma@example.com'],
      ['Diya', 'Nair', 'diya.nair@school.org'],
      ['Rohan', 'Kulkarni', 'rohan@kulkarni.in'],
      ['Ananya', 'Iyer', 'ananya@iyer.co'],
      ['Kabir', 'Mehta', 'kabir@mehta.org'],
      ['Vikram', '', ''],
    ]
  );

  const csvNameEmail = parseCsvGuestRows(
    ['Name, Email', 'Meera Rao, meera@rao.in', 'Rohan, rohan@test.org'].join('\n')
  );
  assert.equal(csvNameEmail.valid.length, 2);
  assert.equal(csvNameEmail.valid[0].email, 'meera@rao.in');
  assert.equal(csvNameEmail.valid[1].firstName, 'Rohan');
  assert.equal(csvNameEmail.valid[1].lastName, '');
  assert.equal(csvNameEmail.valid[1].email, 'rohan@test.org');

  assert.equal(isValidEmailAddress('meera@rao.in'), true);
  assert.equal(isValidEmailAddress('not-an-email'), false);
  assert.equal(buildEmailQrUri('Meera@Rao.in'), 'mailto:meera@rao.in');

  assert.equal(
    resolveInvitationQrTarget({
      qrMode: 'mailto',
      guestEmail: 'meera@rao.in',
      checkinBaseUrl: 'https://zephyr.a.run.app',
      uniqueCode: 'ZEPHYR_26_MEERA_RAO_123456',
      rawToken: 'tok123',
    }),
    'mailto:meera@rao.in'
  );
  const encryptedTarget = resolveInvitationQrTarget({
    qrMode: 'checkin',
    guestEmail: 'meera@rao.in',
    checkinBaseUrl: 'https://zephyr.a.run.app',
    uniqueCode: 'ZEPHYR_26_MEERA_RAO_123456',
    rawToken: 'tok123',
  });
  assert.ok(encryptedTarget.startsWith('ZPH1.'));
  assert.equal(/https?:\/\//i.test(encryptedTarget), false);
  assert.equal(encryptedTarget.includes('ZEPHYR_26_MEERA_RAO_123456'), false);
  assert.deepEqual(parseScannedPassUrl(encryptedTarget), {
    uniqueCode: 'ZEPHYR_26_MEERA_RAO_123456',
    token: 'tok123',
  });
});

import {
  buildGmailRawMessage,
  buildInvitationCodeForRecipient,
  DEFAULT_EVENT_CONFIG,
  FESTIVAL_ADVISORIES,
  formatAttendanceCsv,
  formatDisplayVenue,
  formatRecipientLeadLine,
  formatRecipientPage2Heading,
  formatRecipientSalutationParts,
  QR_PASS_SCAN_NOTE,
} from './zephyrLogic';

test('recipientType generates Dear Parents of / Dear / Welcome to Zephyr salutations and removes School Ground', () => {
  assert.equal(DEFAULT_EVENT_CONFIG.eventVenue, '');
  assert.equal(formatDisplayVenue('School Ground'), '');
  assert.equal(formatDisplayVenue('  school ground '), '');
  assert.equal(formatDisplayVenue('Main Auditorium'), 'Main Auditorium');

  assert.equal(
    formatRecipientSalutationParts('parent', 'Aarav Sharma').fullLine,
    'Dear Parents of Aarav Sharma,'
  );
  assert.equal(
    formatRecipientSalutationParts('teacher', 'Meera Rao').fullLine,
    'Dear Meera Rao,'
  );
  assert.equal(
    formatRecipientSalutationParts('general', '').fullLine,
    'Welcome to Zephyr,'
  );
  assert.match(formatRecipientLeadLine('general', ''), /Welcome/i);
  assert.equal(formatRecipientPage2Heading('teacher'), 'Educator Highlights & Entry Pass');
  assert.equal(formatRecipientPage2Heading('parent'), 'Festival Highlights & Entry Pass');
  assert.equal(formatRecipientPage2Heading('general'), 'Festival Highlights & Entry Pass');

  assert.match(
    buildInvitationCodeForRecipient('general', '', '', 'X9Y8Z7'),
    /^ZEPHYR_26_GUEST_X9Y8Z7$/
  );

  assert.match(FESTIVAL_ADVISORIES.waterBottles, /reusable water bottles/i);
  assert.match(FESTIVAL_ADVISORIES.mosquitoRepellent, /mosquito repellent/i);
  assert.match(FESTIVAL_ADVISORIES.upiPayments, /UPI ID/i);
  assert.equal(
    QR_PASS_SCAN_NOTE,
    'This QR code will be scanned for registration on the day of Zephyr.'
  );
});

test('parseBulkNameLines supports email-only and Nobody name lines and scales cleanly to 1500+ rows', () => {
  const bulk = [
    "Nobody's name, friend1@example.com",
    'friend2@example.com',
    "Nobody's name",
  ].join('\n');
  const parsed = parseBulkNameLines(bulk, { recipientType: 'general' });
  assert.equal(parsed.valid.length, 3);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.valid[0].firstName, 'Guest');
  assert.equal(parsed.valid[0].email, 'friend1@example.com');
  assert.equal(parsed.valid[1].firstName, 'Guest');
  assert.equal(parsed.valid[1].email, 'friend2@example.com');
  assert.equal(parsed.valid[2].firstName, 'Guest');

  const lines1500 = Array.from(
    { length: 1500 },
    (_, i) => `Student${i + 1} Family, guest${i + 1}@example.com`
  ).join('\n');
  const bulk1500 = parseBulkNameLines(lines1500, { recipientType: 'parent' });
  assert.equal(bulk1500.valid.length, 1500);
  assert.equal(bulk1500.valid[1499].email, 'guest1500@example.com');
});

test('formatAttendanceCsv includes Date, Entry Time, Guest Name, Unique ID, Card Color, and People Entered', () => {
  const csv = formatAttendanceCsv(
    [
      {
        firstName: 'Aarav',
        lastName: 'Sharma',
        uniqueCode: 'ZEPHYR_26_AARAV_SHARMA_ABC123',
        cardColor: 'red',
        admittedCount: 2,
        lastEntryAt: '2026-12-23T08:15:00.000Z',
      },
    ],
    2
  );
  const lines = csv.split('\n');
  assert.equal(lines[0], 'Serial No.,Guest Name,Unique ID,Card Color,People Entered,Date,Entry Time');
  assert.match(lines[1], /^1,"Aarav Sharma","ZEPHYR_26_AARAV_SHARMA_ABC123","Red",2,"23 Dec 2026","/);
  assert.match(lines[2], /"TOTAL PEOPLE WHO ENTERED","","",2,"",""/);
});

test('buildGmailRawMessage encodes URL-safe base64 RFC 2822 message with Vedaansh Beria sender and PDF attachment', () => {
  const raw = buildGmailRawMessage({
    to: 'parent@example.com',
    from: 'organizer@school.org',
    senderName: 'Vedaansh Beria',
    replyTo: 'vidhan@example.org',
    subject: 'Zephyr 2026 Invitation — Aarav Sharma',
    textBody: 'Welcome to Zephyr 2026!\nLine 2',
    htmlBody: '<p>Welcome to <strong>Zephyr 2026</strong>!</p>',
    attachmentFilename: 'ZEPHYR_26_AARAV_ABC123.pdf',
    attachmentBase64: Buffer.from('%PDF-1.4 sample').toString('base64'),
  });
  assert.equal(/[+/=]/.test(raw), false);
  const decoded = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.match(decoded, /From: "Vedaansh Beria" <organizer@school\.org>/);
  assert.match(decoded, /Reply-To: vidhan@example\.org/);
  assert.match(decoded, /To: parent@example\.com/);
  assert.match(decoded, /Content-Type: application\/pdf; name="ZEPHYR_26_AARAV_ABC123\.pdf"/);
  assert.match(decoded, /Welcome to Zephyr 2026!\r\nLine 2/);
});

test('buildGmailRawMessage embeds inline CID invitation pages inside multipart/related alongside PDF attachment', () => {
  const raw = buildGmailRawMessage({
    to: 'parent@example.com',
    from: 'organizer@school.org',
    senderName: 'Vedaansh Beria',
    subject: 'Zephyr 2026 Invitation — Aarav Sharma',
    textBody: 'AN INVITATION TO ZEPHYR 2026\nUnique ID: ZEPHYR_26_AARAV_ABC123',
    htmlBody:
      '<div><img src="cid:zephyr-page-1" /><img src="cid:zephyr-page-2" /></div>',
    inlineImages: [
      {
        cid: 'zephyr-page-1',
        filename: 'ZEPHYR_26_AARAV_ABC123_Page1.jpg',
        mimeType: 'image/jpeg',
        base64: Buffer.from('page1-jpeg').toString('base64'),
      },
      {
        cid: 'zephyr-page-2',
        filename: 'ZEPHYR_26_AARAV_ABC123_Page2.jpg',
        mimeType: 'image/jpeg',
        base64: Buffer.from('page2-jpeg').toString('base64'),
      },
    ],
    attachmentFilename: 'ZEPHYR_26_AARAV_ABC123_Zephyr2026.pdf',
    attachmentBase64: Buffer.from('%PDF-1.4 sample').toString('base64'),
  });
  const decoded = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.match(decoded, /Content-Type: multipart\/mixed;/);
  assert.match(decoded, /Content-Type: multipart\/related;/);
  assert.match(decoded, /Content-ID: <zephyr-page-1>/);
  assert.match(decoded, /Content-ID: <zephyr-page-2>/);
  assert.match(decoded, /Content-Disposition: inline; filename="ZEPHYR_26_AARAV_ABC123_Page1\.jpg"/);
  assert.match(decoded, /Content-Type: application\/pdf; name="ZEPHYR_26_AARAV_ABC123_Zephyr2026\.pdf"/);
  assert.equal(/https?:\/\//i.test(decoded), false);
});

test('buildGmailRawMessage sends image-only inline invitation without duplicate PDF attachment when omitted', () => {
  const raw = buildGmailRawMessage({
    to: 'parent@example.com',
    from: 'organizer@school.org',
    senderName: 'Vedaansh Beria',
    subject: 'Zephyr 2026 Invitation — Aarav Sharma',
    textBody: 'AN INVITATION TO ZEPHYR 2026\nUnique ID: ZEPHYR_26_AARAV_ABC123',
    htmlBody:
      '<div><img src="cid:zephyr-page-1" /><img src="cid:zephyr-page-2" /></div>',
    inlineImages: [
      {
        cid: 'zephyr-page-1',
        filename: 'ZEPHYR_26_AARAV_ABC123_Page1.jpg',
        mimeType: 'image/jpeg',
        base64: Buffer.from('page1-jpeg').toString('base64'),
      },
      {
        cid: 'zephyr-page-2',
        filename: 'ZEPHYR_26_AARAV_ABC123_Page2.jpg',
        mimeType: 'image/jpeg',
        base64: Buffer.from('page2-jpeg').toString('base64'),
      },
    ],
  });
  const decoded = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.match(decoded, /Content-Type: multipart\/related;/);
  assert.equal(/multipart\/mixed/i.test(decoded), false);
  assert.equal(/application\/pdf/i.test(decoded), false);
  assert.match(decoded, /Content-ID: <zephyr-page-1>/);
  assert.match(decoded, /Content-ID: <zephyr-page-2>/);
  assert.equal(/https?:\/\//i.test(decoded), false);
});

import {
  filterAttendanceRecords,
  filterInvitationsList,
  runConcurrentTasks,
  verifyGateSecurityCode,
} from './zephyrLogic';

test('verifyGateSecurityCode accepts 1001 and rejects all other codes', () => {
  assert.equal(verifyGateSecurityCode('1001'), true);
  assert.equal(verifyGateSecurityCode(' 1001 '), true);
  assert.equal(verifyGateSecurityCode('1000'), false);
  assert.equal(verifyGateSecurityCode(''), false);
  assert.equal(verifyGateSecurityCode('10012'), false);
});

test('filterInvitationsList filters by name, uniqueCode, status, recipientType, and email status', () => {
  const list = [
    {
      firstName: 'Aarav',
      lastName: 'Sharma',
      uniqueCode: 'ZEPHYR_26_AARAV_SHARMA_111AAA',
      guestEmail: 'aarav@example.com',
      status: 'ACTIVE' as const,
      recipientType: 'parent' as const,
      emailedAt: '2026-11-27T01:00:00.000Z',
    },
    {
      firstName: 'Meera',
      lastName: 'Rao',
      uniqueCode: 'ZEPHYR_26_MEERA_RAO_222BBB',
      guestEmail: 'meera@school.org',
      status: 'ACTIVE' as const,
      recipientType: 'teacher' as const,
      emailedAt: null,
    },
    {
      firstName: 'Kabir',
      lastName: 'Mehta',
      uniqueCode: 'ZEPHYR_26_KABIR_MEHTA_333CCC',
      guestEmail: '',
      status: 'REVOKED' as const,
      recipientType: 'parent' as const,
      emailedAt: null,
    },
  ];

  assert.equal(filterInvitationsList(list, { searchQuery: '222BBB' }).length, 1);
  assert.equal(filterInvitationsList(list, { searchQuery: 'sharma aarav' }).length, 1);
  assert.equal(filterInvitationsList(list, { statusFilter: 'REVOKED' }).length, 1);
  assert.equal(filterInvitationsList(list, { recipientFilter: 'teacher' }).length, 1);
  assert.equal(filterInvitationsList(list, { emailFilter: 'EMAILED' }).length, 1);
  assert.equal(filterInvitationsList(list, { emailFilter: 'NOT_EMAILED' }).length, 1);
  assert.equal(filterInvitationsList(list, { emailFilter: 'NO_EMAIL' }).length, 1);
});

test('filterAttendanceRecords filters by guest name, uniqueCode, people count, and check-in status', () => {
  const rows: RealtimeAttendanceRecord[] = [
    {
      id: 'p1',
      uniqueCode: 'ZEPHYR_26_AARAV_SHARMA_111AAA',
      firstName: 'Aarav',
      lastName: 'Sharma',
      maximumPeople: 2,
      admittedCount: 1,
      status: 'ACTIVE',
      statusLabel: 'Partial',
      submissionCount: 1,
      lastEntryAt: '2026-12-23T08:15:00.000Z',
    },
    {
      id: 'p2',
      uniqueCode: 'ZEPHYR_26_DIYA_NAIR_222BBB',
      firstName: 'Diya',
      lastName: 'Nair',
      maximumPeople: 2,
      admittedCount: 2,
      status: 'ACTIVE',
      statusLabel: 'Complete',
      submissionCount: 1,
      lastEntryAt: '2026-12-23T08:20:00.000Z',
    },
    {
      id: 'p3',
      uniqueCode: 'ZEPHYR_26_KABIR_MEHTA_333CCC',
      firstName: 'Kabir',
      lastName: 'Mehta',
      maximumPeople: 2,
      admittedCount: 0,
      status: 'ACTIVE',
      statusLabel: 'Unused',
      submissionCount: 0,
      lastEntryAt: null,
    },
    {
      id: 'p4',
      uniqueCode: 'ZEPHYR_26_ROHAN_DAS_444DDD',
      firstName: 'Rohan',
      lastName: 'Das',
      maximumPeople: 2,
      admittedCount: 0,
      status: 'REVOKED',
      statusLabel: 'Revoked',
      submissionCount: 0,
      lastEntryAt: null,
    },
  ];

  assert.equal(filterAttendanceRecords(rows, { searchQuery: 'Diya' }).length, 1);
  assert.equal(filterAttendanceRecords(rows, { searchQuery: 'sharma aarav' })[0].id, 'p1');
  assert.equal(filterAttendanceRecords(rows, { searchQuery: '111AAA' }).length, 1);
  assert.equal(filterAttendanceRecords(rows, { peopleFilter: 'ENTERED' }).length, 2);
  // Searching in default ENTERED mode also reveals unentered guests to verify status
  assert.equal(
    filterAttendanceRecords(rows, { peopleFilter: 'ENTERED', searchQuery: 'Kabir' })[0].id,
    'p3'
  );
  assert.equal(filterAttendanceRecords(rows, { peopleFilter: '1' })[0].id, 'p1');
  assert.equal(filterAttendanceRecords(rows, { peopleFilter: '2' })[0].id, 'p2');
  assert.equal(filterAttendanceRecords(rows, { peopleFilter: 'NOT_CHECKED_IN' })[0].id, 'p3');
  assert.equal(filterAttendanceRecords(rows, { peopleFilter: 'REVOKED' })[0].id, 'p4');
});

test('runConcurrentTasks dispatches batches up to concurrency limit and stops cleanly on cancellation', async () => {
  let active = 0;
  let maxObserved = 0;
  const completed: number[] = [];

  const items = [1, 2, 3, 4, 5, 6, 7, 8];
  const results = await runConcurrentTasks(
    items,
    4,
    async (item) => {
      active++;
      maxObserved = Math.max(maxObserved, active);
      await new Promise((r) => setTimeout(r, 15));
      active--;
      return item * 10;
    },
    {
      onItemDone: (_idx, res) => {
        completed.push(res);
      },
    }
  );

  assert.equal(maxObserved, 4);
  assert.deepEqual(results, [10, 20, 30, 40, 50, 60, 70, 80]);
  assert.equal(completed.length, 8);

  let stop = false;
  let processed = 0;
  await runConcurrentTasks(
    [1, 2, 3, 4, 5, 6],
    2,
    async (item) => {
      await new Promise((r) => setTimeout(r, 10));
      processed++;
      if (processed >= 2) stop = true;
      return item;
    },
    { shouldStop: () => stop }
  );
  assert.ok(processed < 6);
});

test('buildGmailRawMessage wraps long inline base64 payloads cleanly into 76-char RFC lines', () => {
  const longBinary = Buffer.alloc(180, 0x41).toString('base64');
  const raw = buildGmailRawMessage({
    to: 'guest@example.com',
    from: 'sender@example.com',
    subject: 'Zephyr 2026 Invitation',
    textBody: 'Plain invitation',
    htmlBody: '<img src="cid:p1" />',
    inlineImages: [
      {
        cid: 'p1',
        filename: 'page1.jpg',
        mimeType: 'image/jpeg',
        base64: longBinary,
      },
    ],
  });
  const decoded = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  const lines = decoded.split('\r\n');
  const b64Lines = lines.filter((l) => /^(?:QUFB){2,}/.test(l));
  assert.ok(b64Lines.length >= 3);
  assert.equal(b64Lines[0].length, 76);
  assert.equal(b64Lines.join(''), longBinary);
});

import { buildScannerUrl, parseScannedPassUrl } from './zephyrLogic';

test('buildScannerUrl normalizes ais-dev origins to public ais-pre /scanner URL', () => {
  assert.equal(
    buildScannerUrl('http://ais-dev-xyz-123.asia-east1.run.app/'),
    'https://ais-pre-xyz-123.asia-east1.run.app/scanner'
  );
  assert.equal(
    buildScannerUrl('https://zephyr-event.a.run.app'),
    'https://zephyr-event.a.run.app/scanner'
  );
});

test('parseScannedPassUrl extracts uniqueCode and token from check-in/gate URLs and rejects invalid QR payloads', () => {
  assert.deepEqual(
    parseScannedPassUrl(
      'https://ais-pre-xyz.a.run.app/check-in/ZEPHYR_26_AARAV_ABC123?token=tok_secret_99'
    ),
    {
      uniqueCode: 'ZEPHYR_26_AARAV_ABC123',
      token: 'tok_secret_99',
    }
  );
  assert.deepEqual(
    parseScannedPassUrl('/gate/ZEPHYR_26_MEERA_111AAA?token=tok_m1'),
    {
      uniqueCode: 'ZEPHYR_26_MEERA_111AAA',
      token: 'tok_m1',
    }
  );
  assert.deepEqual(parseScannedPassUrl('zephyr_26_kabir_777', 'tok_manual'), {
    uniqueCode: 'ZEPHYR_26_KABIR_777',
    token: 'tok_manual',
  });
  // Unrelated URLs or /scanner itself must be rejected
  assert.equal(parseScannedPassUrl('https://ais-pre-xyz.a.run.app/scanner'), null);
  assert.equal(parseScannedPassUrl('https://example.com'), null);
  assert.equal(parseScannedPassUrl('ZEPHYR_26_MISSING_TOKEN'), null);
});

import {
  decodeEncryptedPassQr,
  encodeEncryptedPassQr,
  isOneTimePassAlreadyScanned,
  validateUniqueIdConfirmation,
} from './zephyrLogic';

test('encrypted ZPH1 QR codes cannot be opened as website links and round-trip strictly inside scanner', () => {
  const qrPayload = encodeEncryptedPassQr('ZEPHYR_26_AARAV_SHARMA_K8M2P9', 'PassTok_Secret99');
  assert.ok(qrPayload.startsWith('ZPH1.'));
  assert.equal(/https?:\/\//i.test(qrPayload), false);
  assert.equal(qrPayload.includes('ZEPHYR_26_AARAV_SHARMA_K8M2P9'), false);
  assert.equal(qrPayload.includes('PassTok_Secret99'), false);

  assert.deepEqual(decodeEncryptedPassQr(qrPayload), {
    uniqueCode: 'ZEPHYR_26_AARAV_SHARMA_K8M2P9',
    token: 'PassTok_Secret99',
  });

  // Tampered payload or external scanner text must be rejected
  const tampered = qrPayload.slice(0, -2) + (qrPayload.endsWith('AA') ? 'BB' : 'AA');
  assert.equal(decodeEncryptedPassQr(tampered), null);
  assert.equal(decodeEncryptedPassQr('https://google.com/search?q=zephyr'), null);
});

test('one-time pass helper and Unique ID confirmation behave deterministically', () => {
  assert.equal(isOneTimePassAlreadyScanned(0), false);
  assert.equal(isOneTimePassAlreadyScanned(1), true);
  assert.equal(isOneTimePassAlreadyScanned(2), true);

  assert.equal(
    validateUniqueIdConfirmation(' zephyr_26_aarav_abc ', 'ZEPHYR_26_AARAV_ABC'),
    true
  );
  assert.equal(
    validateUniqueIdConfirmation('ZEPHYR_26_OTHER', 'ZEPHYR_26_AARAV_ABC'),
    false
  );
});

import { hasRequiredGmailScope, parseGoogleTokenInfoResponse } from './zephyrLogic';

test('hasRequiredGmailScope and parseGoogleTokenInfoResponse verify gmail.send grant and signed-in email', () => {
  const sendScope = 'https://www.googleapis.com/auth/gmail.send';
  assert.equal(
    hasRequiredGmailScope('openid email https://www.googleapis.com/auth/gmail.send', sendScope),
    true
  );
  assert.equal(hasRequiredGmailScope('openid email profile', sendScope), false);
  assert.equal(hasRequiredGmailScope('', sendScope), false);

  const valid = parseGoogleTokenInfoResponse(
    {
      scope: 'openid email https://www.googleapis.com/auth/gmail.send',
      email: 'VedaanshBeria@Gmail.com ',
      expires_in: '3599',
    },
    sendScope
  );
  assert.deepEqual(valid, {
    hasRequiredScope: true,
    email: 'vedaanshberia@gmail.com',
    expiresInSeconds: 3599,
  });

  const missingScope = parseGoogleTokenInfoResponse(
    {
      scope: 'openid email',
      email: 'vedaanshberia@gmail.com',
      expires_in: '3599',
    },
    sendScope
  );
  assert.equal(missingScope.hasRequiredScope, false);
});

test('buildGmailRawMessage includes RFC 2387 type="multipart/alternative" and From signed-in email', () => {
  const raw = buildGmailRawMessage({
    to: 'parent@example.com',
    from: 'vedaanshberia@gmail.com',
    senderName: 'Vedaansh Beria',
    subject: 'Zephyr 2026 Invitation — Aarav Sharma',
    textBody: 'Plain invitation',
    htmlBody: '<div><img src="cid:zephyr-page-1" /><img src="cid:zephyr-page-2" /></div>',
    inlineImages: [
      {
        cid: 'zephyr-page-1',
        filename: 'p1.jpg',
        mimeType: 'image/jpeg',
        base64: Buffer.from('img1').toString('base64'),
      },
      {
        cid: 'zephyr-page-2',
        filename: 'p2.jpg',
        mimeType: 'image/jpeg',
        base64: Buffer.from('img2').toString('base64'),
      },
    ],
  });
  const decoded = Buffer.from(raw.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
  assert.match(decoded, /Content-Type: multipart\/related; type="multipart\/alternative";/);
  assert.match(decoded, /From: "Vedaansh Beria" <vedaanshberia@gmail\.com>/);
  assert.match(decoded, /To: parent@example\.com/);
});

import {
  getInvitationCardPalette,
  INVITATION_CARD_COLOR_OPTIONS,
  normalizeCardColor,
  normalizeInvitationClass,
} from './zephyrLogic';

test('pastel invitation card palettes support green, red, and blue with distinct colors', () => {
  assert.equal(normalizeCardColor(undefined), 'green');
  assert.equal(normalizeCardColor('RED'), 'red');
  assert.equal(normalizeCardColor(' Blue '), 'blue');
  assert.equal(normalizeCardColor('purple'), 'green');

  assert.deepEqual(
    INVITATION_CARD_COLOR_OPTIONS.map((p) => p.id),
    ['green', 'red', 'blue']
  );

  const green = getInvitationCardPalette('green');
  const red = getInvitationCardPalette('red');
  const blue = getInvitationCardPalette('blue');

  assert.notEqual(green.cardGradient[1], red.cardGradient[1]);
  assert.notEqual(red.cardGradient[1], blue.cardGradient[1]);
  assert.notEqual(green.cardGradient[1], blue.cardGradient[1]);
  assert.notEqual(green.noteCardBg, red.noteCardBg);
  assert.notEqual(red.passCardBorder, blue.passCardBorder);
  assert.equal(red.label, 'Red');
  assert.equal(blue.label, 'Blue');
  assert.equal(green.label, 'Green');
});

test('normalizeInvitationClass, bulk [Class: ...] parsing, and class search filters work reliably', () => {
  assert.equal(normalizeInvitationClass('  Class   8A  '), 'Class 8A');
  assert.equal(normalizeInvitationClass(''), '');

  const parsedBulk = parseBulkNameLines(
    [
      'Aarav Sharma, aarav@example.com [Class: Grade 9A]',
      'Diya Nair [Class: Class 10B]',
      'Rohan Das',
    ].join('\n')
  );
  assert.equal(parsedBulk.valid.length, 3);
  assert.equal(parsedBulk.valid[0].email, 'aarav@example.com');
  assert.equal(parsedBulk.valid[0].studentClass, 'Grade 9A');
  assert.equal(parsedBulk.valid[1].firstName, 'Diya');
  assert.equal(parsedBulk.valid[1].lastName, 'Nair');
  assert.equal(parsedBulk.valid[1].studentClass, 'Class 10B');
  assert.equal(parsedBulk.valid[2].studentClass, undefined);

  const filteredInv = filterInvitationsList(
    [
      {
        firstName: 'Aarav',
        lastName: 'Sharma',
        uniqueCode: 'ZEPHYR_26_AARAV_111AAA',
        studentClass: 'Grade 9A',
        cardColor: 'red',
        status: 'ACTIVE',
        recipientType: 'parent',
      },
      {
        firstName: 'Diya',
        lastName: 'Nair',
        uniqueCode: 'ZEPHYR_26_DIYA_222BBB',
        studentClass: 'Class 8B',
        cardColor: 'blue',
        status: 'ACTIVE',
        recipientType: 'parent',
      },
    ],
    { searchQuery: 'grade 9a' }
  );
  assert.equal(filteredInv.length, 1);
  assert.equal(filteredInv[0].uniqueCode, 'ZEPHYR_26_AARAV_111AAA');

  const filteredAtt = filterAttendanceRecords(
    [
      {
        id: 'p1',
        uniqueCode: 'ZEPHYR_26_AARAV_111AAA',
        firstName: 'Aarav',
        lastName: 'Sharma',
        studentClass: 'Grade 9A',
        maximumPeople: 2,
        admittedCount: 0,
        status: 'ACTIVE',
        statusLabel: 'Unused',
        submissionCount: 0,
        lastEntryAt: null,
      },
    ],
    { searchQuery: '9a', peopleFilter: 'ENTERED' }
  );
  assert.equal(filteredAtt.length, 1);
});

import {
  extractClassAndSection,
  filterCsvGuestRowsByClassAndSection,
  formatSelectedClassFilterLabel,
  summarizeCsvClassesAndSections,
} from './zephyrLogic';

test('extractClassAndSection handles separate Class + Section, combined 8A, Roman numerals, and avoids doubling', () => {
  assert.deepEqual(extractClassAndSection('Class 8', 'A'), {
    className: 'Class 8',
    sectionName: 'A',
    displayClass: 'Class 8A',
  });
  assert.deepEqual(extractClassAndSection('8A'), {
    className: 'Class 8',
    sectionName: 'A',
    displayClass: 'Class 8A',
  });
  assert.deepEqual(extractClassAndSection('Grade 10-B'), {
    className: 'Grade 10',
    sectionName: 'B',
    displayClass: 'Grade 10B',
  });
  assert.deepEqual(extractClassAndSection('VIII-C'), {
    className: 'Class VIII',
    sectionName: 'C',
    displayClass: 'Class VIIIC',
  });
  // Must not split Roman numerals like IX or XI into class + section
  assert.deepEqual(extractClassAndSection('IX'), {
    className: 'Class IX',
    sectionName: '',
    displayClass: 'Class IX',
  });
  assert.deepEqual(extractClassAndSection('Class 8A', 'A'), {
    className: 'Class 8',
    sectionName: 'A',
    displayClass: 'Class 8A',
  });
});

test('parseCsvGuestRows parses Class, Section, and Class Instruction columns and filters cleanly across 1500+ rows', () => {
  const csv = [
    'Student Name, Email, Class, Section, Class Instruction',
    'Aarav Sharma, aarav@school.org, 8, A, Report at Gate 2 by 1:15 PM',
    'Diya Nair, diya@school.org, Class 8, B, Report at Gate 2 by 1:15 PM',
    'Rohan Kulkarni, rohan@school.org, Class 9, A, Auditorium seating',
    'Meera Rao, meera@school.org, 10C, , Main stage',
  ].join('\n');

  const parsed = parseCsvGuestRows(csv);
  assert.equal(parsed.errors.length, 0);
  assert.equal(parsed.valid.length, 4);
  assert.deepEqual(
    parsed.valid.map((r) => [r.className, r.sectionName, r.studentClass, r.instruction]),
    [
      ['Class 8', 'A', 'Class 8A', 'Report at Gate 2 by 1:15 PM'],
      ['Class 8', 'B', 'Class 8B', 'Report at Gate 2 by 1:15 PM'],
      ['Class 9', 'A', 'Class 9A', 'Auditorium seating'],
      ['Class 10', 'C', 'Class 10C', 'Main stage'],
    ]
  );

  const summary = summarizeCsvClassesAndSections(parsed.valid);
  assert.deepEqual(summary.classes, ['Class 8', 'Class 9', 'Class 10']);
  assert.deepEqual(summary.allSections, ['A', 'B', 'C']);
  assert.deepEqual(summary.sectionsByClass['Class 8'], ['A', 'B']);
  assert.deepEqual(summary.sectionsByClass['Class 9'], ['A']);
  assert.equal(summary.hasClassMetadata, true);
  assert.equal(summary.instructions.length, 3);

  const class8A = filterCsvGuestRowsByClassAndSection(parsed.valid, {
    selectedClass: 'Class 8',
    selectedSections: ['A'],
  });
  assert.equal(class8A.length, 1);
  assert.equal(class8A[0].firstName, 'Aarav');

  const class8AB = filterCsvGuestRowsByClassAndSection(parsed.valid, {
    selectedClass: 'Class 8',
    selectedSections: ['A', 'B'],
  });
  assert.equal(class8AB.length, 2);

  assert.equal(formatSelectedClassFilterLabel('Class 8', ['A']), 'Class 8A');
  assert.equal(formatSelectedClassFilterLabel('Class 8', ['A', 'B']), 'Class 8 (A, B)');
  assert.equal(formatSelectedClassFilterLabel('', ['A']), 'Section A');

  // Verify 1,500-row CSV parsing + filtering speed & accuracy
  const largeLines = ['First Name, Last Name, Email, Class, Section'];
  for (let i = 0; i < 1500; i++) {
    const cls = i % 3 === 0 ? '8' : i % 3 === 1 ? '9' : '10';
    const sec = i % 2 === 0 ? 'A' : 'B';
    largeLines.push(`Student${i}, Family${i}, student${i}@school.org, ${cls}, ${sec}`);
  }
  const largeParsed = parseCsvGuestRows(largeLines.join('\n'));
  assert.equal(largeParsed.valid.length, 1500);
  const only8A = filterCsvGuestRowsByClassAndSection(largeParsed.valid, {
    selectedClass: 'Class 8',
    selectedSections: ['A'],
  });
  assert.equal(only8A.length, 250);
  assert.ok(only8A.every((r) => r.studentClass === 'Class 8A'));
});

import {
  createInvitationSendTask,
  resolveScopedTaskInvitations,
} from './zephyrLogic';

test('createInvitationSendTask and resolveScopedTaskInvitations strictly isolate sending to that task only', () => {
  assert.equal(createInvitationSendTask('single', 'Empty', []), null);

  const task = createInvitationSendTask(
    'csv',
    'CSV · Class 8A',
    [{ id: 'inv-new-1' }, { id: 'inv-new-2' }, { id: 'inv-new-1' }, { id: 'inv-new-3' }],
    '2026-12-02T01:00:00.000Z'
  );
  assert.ok(task);
  assert.deepEqual(task.invitationIds, ['inv-new-1', 'inv-new-2', 'inv-new-3']);

  const allInvitations = [
    {
      id: 'inv-old-unsent',
      status: 'ACTIVE' as const,
      guestEmail: 'old.unrelated@school.org',
      emailedAt: null,
    },
    {
      id: 'inv-new-1',
      status: 'ACTIVE' as const,
      guestEmail: 'aarav@school.org',
      emailedAt: null,
    },
    {
      id: 'inv-new-2',
      status: 'ACTIVE' as const,
      guestEmail: 'diya@school.org',
      emailedAt: '2026-12-02T01:05:00.000Z',
    },
    {
      id: 'inv-new-3',
      status: 'REVOKED' as const,
      guestEmail: 'revoked@school.org',
      emailedAt: null,
    },
  ];

  const scoped = resolveScopedTaskInvitations(allInvitations, task);
  assert.deepEqual(
    scoped.taskInvitations.map((r) => r.id),
    ['inv-new-1', 'inv-new-2', 'inv-new-3']
  );
  // Old unrelated unsent invitation MUST never appear in task targets
  assert.equal(scoped.emailable.length, 2);
  assert.deepEqual(
    scoped.unsentEmailable.map((r) => r.id),
    ['inv-new-1']
  );
  assert.equal(scoped.alreadySentCount, 1);

  const emptyScoped = resolveScopedTaskInvitations(allInvitations, null);
  assert.deepEqual(emptyScoped, {
    taskInvitations: [],
    emailable: [],
    unsentEmailable: [],
    alreadySentCount: 0,
  });
});

import { computeColorAttendanceBreakdown } from './zephyrLogic';

test('computeColorAttendanceBreakdown and colorFilter accurately aggregate and filter by pastel invitation color', () => {
  const records = [
    {
      id: 'p1',
      uniqueCode: 'ZEPHYR_26_AARAV_111AAA',
      firstName: 'Aarav',
      lastName: 'Sharma',
      cardColor: 'red' as const,
      maximumPeople: 2,
      admittedCount: 2,
      status: 'ACTIVE' as const,
      statusLabel: 'Complete' as const,
      submissionCount: 1,
      lastEntryAt: '2026-12-23T08:15:00.000Z',
    },
    {
      id: 'p2',
      uniqueCode: 'ZEPHYR_26_DIYA_222BBB',
      firstName: 'Diya',
      lastName: 'Nair',
      cardColor: 'green' as const,
      maximumPeople: 2,
      admittedCount: 1,
      status: 'ACTIVE' as const,
      statusLabel: 'Partial' as const,
      submissionCount: 1,
      lastEntryAt: '2026-12-23T08:30:00.000Z',
    },
    {
      id: 'p3',
      uniqueCode: 'ZEPHYR_26_KABIR_333CCC',
      firstName: 'Kabir',
      lastName: 'Verma',
      cardColor: 'blue' as const,
      maximumPeople: 2,
      admittedCount: 0,
      status: 'ACTIVE' as const,
      statusLabel: 'Unused' as const,
      submissionCount: 0,
      lastEntryAt: null,
    },
    {
      id: 'p4',
      uniqueCode: 'ZEPHYR_26_REVOKED_444DDD',
      firstName: 'Rohan',
      lastName: 'Das',
      cardColor: 'red' as const,
      maximumPeople: 2,
      admittedCount: 0,
      status: 'REVOKED' as const,
      statusLabel: 'Revoked' as const,
      submissionCount: 0,
      lastEntryAt: null,
    },
  ];

  const breakdown = computeColorAttendanceBreakdown(records);
  assert.deepEqual(breakdown.red, {
    color: 'red',
    label: 'Red',
    enteredGuests: 1,
    peopleEntered: 2,
    totalInvited: 1, // Revoked excluded from totalInvited
  });
  assert.deepEqual(breakdown.green, {
    color: 'green',
    label: 'Green',
    enteredGuests: 1,
    peopleEntered: 1,
    totalInvited: 1,
  });
  assert.deepEqual(breakdown.blue, {
    color: 'blue',
    label: 'Blue',
    enteredGuests: 0,
    peopleEntered: 0,
    totalInvited: 1,
  });

  // Filter by color
  const onlyRed = filterAttendanceRecords(records, { colorFilter: 'red' });
  assert.equal(onlyRed.length, 2);
  assert.ok(onlyRed.every((r) => r.cardColor === 'red'));

  const onlyGreen = filterAttendanceRecords(records, { colorFilter: 'green' });
  assert.equal(onlyGreen.length, 1);
  assert.equal(onlyGreen[0].firstName, 'Diya');

  // Search by color name (e.g. "blue")
  const searchBlue = filterAttendanceRecords(records, { searchQuery: 'blue' });
  assert.equal(searchBlue.length, 1);
  assert.equal(searchBlue[0].firstName, 'Kabir');
});

import {
  DEFAULT_DATE_COLOR_SLOTS,
  mergeDateColorSlots,
  resolveTimeSlotForDateAndColor,
  serializeDateColorSlots,
  validateCsvGuestImport,
} from './zephyrLogic';
import {
  classifyGmailHttpError,
  EmailQueueManager,
} from './emailQueueWorker';

test('resolveTimeSlotForDateAndColor resolves 9th December 2026 timings for Green, Red, and Blue automatically', () => {
  const schedule = mergeDateColorSlots(DEFAULT_DATE_COLOR_SLOTS);

  // All 9 Dec 2026 input formats should map automatically
  assert.equal(
    resolveTimeSlotForDateAndColor('9th December 2026', 'green', schedule),
    '9:20 AM – 12:15 PM'
  );
  assert.equal(
    resolveTimeSlotForDateAndColor('2026-12-09', 'red', schedule),
    '9:30 AM – 12:30 PM'
  );
  assert.equal(
    resolveTimeSlotForDateAndColor('Wednesday, 9 December 2026', 'blue', schedule),
    '1:15 AM – 4:00 PM'
  );

  // Custom date override + serialization round-trip
  const custom = mergeDateColorSlots(
    serializeDateColorSlots({
      ...schedule,
      '2026-12-10': {
        green: '10:00 AM – 1:00 PM',
        red: '1:30 PM – 4:30 PM',
        blue: '5:00 PM – 7:30 PM',
      },
    })
  );
  assert.equal(
    resolveTimeSlotForDateAndColor('10 December 2026', 'red', custom),
    '1:30 PM – 4:30 PM'
  );
  // Unconfigured date returns null
  assert.equal(
    resolveTimeSlotForDateAndColor('Wednesday, 23 December 2026', 'green', custom),
    null
  );
});

test('validateCsvGuestImport detects missing Class, Section, Email, invalid Email, and scales to 3,200+ rows', () => {
  const csvWithIssues = [
    'Name,Class,Section,Email',
    'Aarav Sharma,8,A,aarav@example.com',
    'Diya Nair,,B,diya@example.com',
    'Rohan Das,9,,rohan@example.com',
    'Meera Rao,10,C,',
    'Kabir Verma,8,A,not-an-email',
  ].join('\n');

  const report = validateCsvGuestImport(csvWithIssues);
  assert.equal(report.hasWarnings, true);
  assert.equal(report.totalParsedRows, 4);
  assert.equal(report.completeCount, 1);
  assert.equal(report.incompleteCount, 3);
  assert.equal(report.missingClassCount, 1);
  assert.equal(report.missingSectionCount, 1);
  assert.equal(report.missingEmailCount, 1);
  assert.equal(report.invalidEmailCount, 1);
  assert.equal(report.parseErrorCount, 1);
  assert.equal(report.issues.length, 4);

  // Clean complete CSV passes with zero warnings even at 3,200 rows
  const lines = ['Name,Class,Section,Email'];
  for (let i = 1; i <= 3200; i++) {
    lines.push(`Student${i} Test,8,A,student${i}@school.org`);
  }
  const bulkReport = validateCsvGuestImport(lines.join('\n'));
  assert.equal(bulkReport.hasWarnings, false);
  assert.equal(bulkReport.totalParsedRows, 3200);
  assert.equal(bulkReport.completeCount, 3200);
  assert.equal(bulkReport.incompleteCount, 0);
});

test('EmailQueueManager batches Gmail sends, classifies 429/401 errors, and resumes cleanly', async () => {
  assert.equal(classifyGmailHttpError(429, { error: { message: 'Rate Limit Exceeded' } }, '2').kind, 'rate_limit');
  assert.equal(
    classifyGmailHttpError(403, { error: { message: 'Daily User Sending Quota Exceeded' } }).kind,
    'daily_quota'
  );
  assert.equal(classifyGmailHttpError(401, { error: { message: 'Invalid Credentials' } }).kind, 'auth');

  let attemptsForGuest2 = 0;
  let forceAuthFailOnGuest3 = true;

  const manager = new EmailQueueManager(async ({ to, accessToken }) => {
    if (to === 'guest2@example.com' && attemptsForGuest2 === 0) {
      attemptsForGuest2++;
      return {
        ok: false,
        status: 500,
        body: { error: { message: 'Transient backend blip' } },
      };
    }
    if (to === 'guest3@example.com' && forceAuthFailOnGuest3 && accessToken === 'tok-initial') {
      return {
        ok: false,
        status: 401,
        body: { error: { message: 'Token expired' } },
      };
    }
    return { ok: true, messageId: `msg_${to}` };
  });

  const job = manager.createJob({
    accessToken: 'tok-initial',
    senderEmail: 'teacher.account@school.org',
    senderName: 'Faculty Sender',
    totalExpected: 3,
    ratePreset: 'safe',
  });

  const makeItem = (id: string, to: string) => ({
    id,
    uniqueCode: `ZEPHYR_26_${id.toUpperCase()}`,
    to,
    subject: 'Zephyr 2026',
    textBody: 'Hello',
    htmlBody: '<p>Hello</p>',
    page1Base64: 'AAAA',
    page2Base64: 'BBBB',
  });

  manager.enqueueItems(
    job.jobId,
    [
      makeItem('i1', 'guest1@example.com'),
      makeItem('i2', 'guest2@example.com'),
      makeItem('i3', 'guest3@example.com'),
    ],
    true
  );

  // Wait for auth_required stop on i3 after i1 & i2 (after 500 retry) succeed
  let snap = manager.getJobSnapshot(job.jobId, 0);
  for (let i = 0; i < 80 && snap && snap.status !== 'auth_required' && snap.status !== 'completed'; i++) {
    await new Promise((r) => setTimeout(r, 120));
    snap = manager.getJobSnapshot(job.jobId, 0);
  }
  assert.ok(snap);
  assert.equal(snap.status, 'auth_required');
  assert.equal(snap.sentCount, 2);
  assert.deepEqual(snap.newSentIds, ['i1', 'i2']);

  // Refresh token with new credentials and resume
  forceAuthFailOnGuest3 = false;
  manager.updateTokenAndResume(job.jobId, 'tok-refreshed', 'teacher.account@school.org');
  let cursor = snap.nextSentCursor;

  for (let i = 0; i < 60; i++) {
    snap = manager.getJobSnapshot(job.jobId, cursor);
    if (snap && snap.status === 'completed') break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(snap);
  assert.equal(snap.status, 'completed');
  assert.equal(snap.sentCount, 3);
  assert.equal(snap.failedCount, 0);
  assert.deepEqual(snap.newSentIds, ['i3']);
});


