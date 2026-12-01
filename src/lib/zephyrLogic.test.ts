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

test('formatAttendanceCsv includes Date, Entry Time, Guest Name, Unique ID, and People Entered', () => {
  const csv = formatAttendanceCsv(
    [
      {
        firstName: 'Aarav',
        lastName: 'Sharma',
        uniqueCode: 'ZEPHYR_26_AARAV_SHARMA_ABC123',
        admittedCount: 2,
        lastEntryAt: '2026-12-23T08:15:00.000Z',
      },
    ],
    2
  );
  const lines = csv.split('\n');
  assert.equal(lines[0], 'Serial No.,Guest Name,Unique ID,People Entered,Date,Entry Time');
  assert.match(lines[1], /^1,"Aarav Sharma","ZEPHYR_26_AARAV_SHARMA_ABC123",2,"23 Dec 2026","/);
  assert.match(lines[2], /"TOTAL PEOPLE WHO ENTERED","",2,"",""/);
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
