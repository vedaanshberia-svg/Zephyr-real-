import { sql } from 'drizzle-orm';
import { db } from './index.ts';
import { accountConfigs, eventConfig, eventSchedules, invitations } from './schema.ts';
import { DEFAULT_EVENT_CONFIG } from '../lib/zephyrLogic.ts';

let seededOnce = false;
let seedingPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (seededOnce) return;
  if (!seedingPromise) {
    seedingPromise = (async () => {
      try {
        await db
          .insert(eventConfig)
          .values({
            id: 1,
            ...DEFAULT_EVENT_CONFIG,
          })
          .onConflictDoNothing();

        await Promise.all([
          db
            .update(eventConfig)
            .set({ eventVenue: '' })
            .where(sql`LOWER(TRIM(${eventConfig.eventVenue})) = 'school ground'`),
          db
            .update(accountConfigs)
            .set({ eventVenue: '' })
            .where(sql`LOWER(TRIM(${accountConfigs.eventVenue})) = 'school ground'`),
          db
            .update(eventSchedules)
            .set({ eventVenue: '' })
            .where(sql`LOWER(TRIM(${eventSchedules.eventVenue})) = 'school ground'`),
          db
            .update(invitations)
            .set({ eventVenue: '' })
            .where(sql`LOWER(TRIM(${invitations.eventVenue})) = 'school ground'`),
        ]);

        seededOnce = true;
      } catch (err) {
        seedingPromise = null;
        throw new Error('Failed to initialize default event configuration.', {
          cause: err,
        });
      }
    })();
  }
  return seedingPromise;
}
