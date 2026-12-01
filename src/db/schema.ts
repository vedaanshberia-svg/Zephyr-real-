import { relations, sql } from 'drizzle-orm';
import {
  boolean,
  check,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const adminAccounts = pgTable('admin_accounts', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: text('owner_id').notNull().unique(),
  email: text('email').notNull().unique(),
  fullName: text('full_name').notNull(),
  passwordHash: text('password_hash'),
  authProvider: text('auth_provider').notNull().default('password'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const invitations = pgTable(
  'invitations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: text('owner_id').notNull().default('legacy'),
    uniqueCode: text('unique_code').notNull().unique(),
    firstName: text('first_name').notNull(),
    lastName: text('last_name').notNull(),
    guestEmail: text('guest_email').notNull().default(''),
    recipientType: text('recipient_type').notNull().default('parent'),
    qrMode: text('qr_mode').notNull().default('checkin'),
    studentClass: text('student_class').notNull().default(''),
    eventDate: text('event_date').notNull().default('Wednesday, 23 December 2026'),
    eventTime: text('event_time').notNull().default('1:30 PM – 5:30 PM'),
    eventVenue: text('event_venue').notNull().default(''),
    qrTokenHash: text('qr_token_hash').notNull().unique(),
    qrTokenEncrypted: text('qr_token_encrypted').notNull(),
    maximumPeople: integer('maximum_people').notNull().default(2),
    admittedCount: integer('admitted_count').notNull().default(0),
    status: text('status').notNull().default('ACTIVE'),
    emailedAt: timestamp('emailed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('invitations_admitted_non_negative', sql`${table.admittedCount} >= 0`),
    check('invitations_admitted_lte_max', sql`${table.admittedCount} <= ${table.maximumPeople}`),
    check('invitations_max_two', sql`${table.maximumPeople} = 2`),
    check('invitations_status_valid', sql`${table.status} IN ('ACTIVE', 'REVOKED')`),
    check('invitations_qr_mode_valid', sql`${table.qrMode} IN ('checkin', 'mailto')`),
    check('invitations_recipient_type_valid', sql`${table.recipientType} IN ('parent', 'teacher', 'general')`),
  ]
);

export const entryRecords = pgTable(
  'entry_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    invitationId: uuid('invitation_id')
      .references(() => invitations.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    peopleEntered: integer('people_entered').notNull(),
    staffId: text('staff_id').notNull(),
    entryTimestamp: timestamp('entry_timestamp', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('entry_records_people_valid', sql`${table.peopleEntered} IN (1, 2)`),
  ]
);

export const profiles = pgTable(
  'profiles',
  {
    userId: text('user_id').primaryKey(),
    email: text('email').notNull().unique(),
    fullName: text('full_name').notNull(),
    role: text('role').notNull().default('ADMIN'),
    active: boolean('active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    check('profiles_role_valid', sql`${table.role} IN ('ADMIN', 'REGISTRATION_STAFF')`),
  ]
);

export const eventConfig = pgTable('event_config', {
  id: integer('id').primaryKey().default(1),
  greetingPrefix: text('greeting_prefix').notNull(),
  festivalTagline: text('festival_tagline').notNull(),
  eventDate: text('event_date').notNull(),
  eventTime: text('event_time').notNull(),
  eventVenue: text('event_venue').notNull(),
  noteOne: text('note_one').notNull(),
  noteTwo: text('note_two').notNull(),
  signOff: text('sign_off').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const accountConfigs = pgTable('account_configs', {
  ownerId: text('owner_id').primaryKey(),
  greetingPrefix: text('greeting_prefix').notNull(),
  festivalTagline: text('festival_tagline').notNull(),
  eventDate: text('event_date').notNull(),
  eventTime: text('event_time').notNull(),
  eventVenue: text('event_venue').notNull(),
  noteOne: text('note_one').notNull(),
  noteTwo: text('note_two').notNull(),
  signOff: text('sign_off').notNull(),
  selectedClasses: text('selected_classes').notNull().default(''),
  setupCompleted: boolean('setup_completed').notNull().default(false),
  checkinBaseUrlOverride: text('checkin_base_url_override').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const eventSchedules = pgTable('event_schedules', {
  id: uuid('id').defaultRandom().primaryKey(),
  ownerId: text('owner_id').notNull(),
  label: text('label').notNull(),
  eventDate: text('event_date').notNull(),
  eventTime: text('event_time').notNull(),
  eventVenue: text('event_venue').notNull().default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const pinLockouts = pgTable('pin_lockouts', {
  clientKey: text('client_key').primaryKey(),
  failedAttempts: integer('failed_attempts').notNull().default(0),
  lockedUntil: timestamp('locked_until', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const systemSecrets = pgTable('system_secrets', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const invitationsRelations = relations(invitations, ({ many }) => ({
  entryRecords: many(entryRecords),
}));

export const entryRecordsRelations = relations(entryRecords, ({ one }) => ({
  invitation: one(invitations, {
    fields: [entryRecords.invitationId],
    references: [invitations.id],
  }),
}));

export type AdminAccountRow = typeof adminAccounts.$inferSelect;
export type InvitationRow = typeof invitations.$inferSelect;
export type EntryRecordRow = typeof entryRecords.$inferSelect;
export type ProfileRow = typeof profiles.$inferSelect;
export type EventConfigRow = typeof eventConfig.$inferSelect;
export type AccountConfigRow = typeof accountConfigs.$inferSelect;
export type EventScheduleRow = typeof eventSchedules.$inferSelect;
