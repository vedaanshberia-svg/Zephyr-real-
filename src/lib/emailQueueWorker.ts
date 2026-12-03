import { buildGmailRawMessage } from './zephyrLogic.ts';

export type EmailQueueRatePreset = 'safe' | 'balanced' | 'workspace_fast';

export interface EmailQueueRateConfig {
  preset: EmailQueueRatePreset;
  label: string;
  batchSize: number;
  concurrency: number;
  delayBetweenEmailsMs: number;
  delayBetweenBatchesMs: number;
}

export const EMAIL_QUEUE_RATE_CONFIGS: Record<EmailQueueRatePreset, EmailQueueRateConfig> = {
  safe: {
    preset: 'safe',
    label: 'Safe Rate (~1.3 emails/sec · 15/batch)',
    batchSize: 15,
    concurrency: 1,
    delayBetweenEmailsMs: 650,
    delayBetweenBatchesMs: 2800,
  },
  balanced: {
    preset: 'balanced',
    label: 'Balanced Batch (~1.8 emails/sec · 20/batch)',
    batchSize: 20,
    concurrency: 2,
    delayBetweenEmailsMs: 480,
    delayBetweenBatchesMs: 2000,
  },
  workspace_fast: {
    preset: 'workspace_fast',
    label: 'Fast Workspace (~2.2 emails/sec · 25/batch)',
    batchSize: 25,
    concurrency: 2,
    delayBetweenEmailsMs: 360,
    delayBetweenBatchesMs: 1400,
  },
};

export interface EmailQueueItemPayload {
  id: string;
  uniqueCode: string;
  to: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  page1Base64: string;
  page2Base64: string;
}

export interface EmailQueueFailureRecord {
  id: string;
  uniqueCode: string;
  to: string;
  error: string;
  retryable: boolean;
  attempts: number;
}

export type EmailQueueJobStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'cooling_down'
  | 'auth_required'
  | 'quota_paused'
  | 'completed'
  | 'cancelled';

export interface EmailQueueJobSnapshot {
  jobId: string;
  status: EmailQueueJobStatus;
  senderEmail: string;
  senderName: string;
  ratePreset: EmailQueueRatePreset;
  batchSize: number;
  totalExpected: number;
  enqueuedCount: number;
  inputFinalized: boolean;
  pendingCount: number;
  processedCount: number;
  sentCount: number;
  failedCount: number;
  currentBatch: number;
  totalBatches: number;
  currentRecipient: string;
  lastError: string;
  cooldownUntil: number | null;
  sentIds: string[];
  failures: EmailQueueFailureRecord[];
  createdAt: number;
  updatedAt: number;
}

export type GmailErrorClassification =
  | { kind: 'ok' }
  | { kind: 'rate_limit'; retryAfterMs: number; message: string }
  | { kind: 'daily_quota'; message: string }
  | { kind: 'auth'; message: string }
  | { kind: 'transient'; retryAfterMs: number; message: string }
  | { kind: 'permanent'; message: string };

export function computeRateLimitBackoffMs(attempt: number, retryAfterHeader?: string | null): number {
  if (retryAfterHeader) {
    const secs = Number(retryAfterHeader.trim());
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(Math.max(Math.round(secs * 1000), 1000), 120_000);
    }
  }
  const safeAttempt = Math.max(0, Math.min(attempt, 6));
  const base = 4000 * Math.pow(2, safeAttempt);
  return Math.min(base, 60_000);
}

export function classifyGmailHttpError(
  status: number,
  body: unknown,
  retryAfterHeader?: string | null,
  attempt = 0
): GmailErrorClassification {
  if (status >= 200 && status < 300) {
    return { kind: 'ok' };
  }

  const errObj =
    body && typeof body === 'object' && 'error' in body
      ? (body as { error?: { message?: unknown; status?: unknown; errors?: Array<{ reason?: unknown }> } }).error
      : undefined;
  const rawMessage = typeof errObj?.message === 'string' ? errObj.message : `Gmail API returned HTTP ${status}.`;
  const reasonList = Array.isArray(errObj?.errors)
    ? errObj!.errors.map((e) => (typeof e?.reason === 'string' ? e.reason : '')).filter(Boolean)
    : [];
  const combined = `${rawMessage} ${reasonList.join(' ')}`.toLowerCase();

  if (
    combined.includes('dailylimitexceeded') ||
    combined.includes('daily user sending quota') ||
    combined.includes('daily sending quota') ||
    combined.includes('limit exceeded for sending mail')
  ) {
    return {
      kind: 'daily_quota',
      message: rawMessage || 'Gmail daily sending quota reached for this Google account.',
    };
  }

  if (
    status === 429 ||
    combined.includes('ratelimitexceeded') ||
    combined.includes('userratelimitexceeded') ||
    combined.includes('too many concurrent requests') ||
    combined.includes('too many requests') ||
    combined.includes('quotaexceeded')
  ) {
    return {
      kind: 'rate_limit',
      retryAfterMs: computeRateLimitBackoffMs(attempt, retryAfterHeader),
      message: rawMessage || 'Gmail sending rate limit hit; cooling down before retrying.',
    };
  }

  if (
    status === 401 ||
    (status === 403 &&
      (combined.includes('insufficient') ||
        combined.includes('permission') ||
        combined.includes('auth') ||
        combined.includes('credential') ||
        combined.includes('token')))
  ) {
    return {
      kind: 'auth',
      message:
        rawMessage ||
        'Gmail authorization expired or missing gmail.send permission. Please reconnect Gmail to resume.',
    };
  }

  if (status === 403) {
    return {
      kind: 'auth',
      message:
        rawMessage ||
        'Gmail rejected this request due to permissions or account restrictions.',
    };
  }

  if (status >= 500 || status === 408) {
    return {
      kind: 'transient',
      retryAfterMs: Math.min(2000 * (attempt + 1), 20_000),
      message: rawMessage,
    };
  }

  return {
    kind: 'permanent',
    message: rawMessage,
  };
}

export type QueueSendDispatcher = (params: {
  accessToken: string;
  raw: string;
  to: string;
  uniqueCode: string;
}) => Promise<
  | { ok: true; messageId: string }
  | { ok: false; status: number; body: unknown; retryAfter?: string | null; networkError?: string }
>;

export async function defaultGmailRestDispatcher(params: {
  accessToken: string;
  raw: string;
}): Promise<
  | { ok: true; messageId: string }
  | { ok: false; status: number; body: unknown; retryAfter?: string | null; networkError?: string }
> {
  try {
    const res = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${params.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ raw: params.raw }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.ok) {
      return { ok: true, messageId: String((body as { id?: unknown })?.id || '') };
    }
    return {
      ok: false,
      status: res.status,
      body,
      retryAfter: res.headers.get('Retry-After'),
    };
  } catch (err: unknown) {
    return {
      ok: false,
      status: 503,
      body: {},
      networkError: err instanceof Error ? err.message : 'Network error reaching Gmail API.',
    };
  }
}

interface InternalQueueItem {
  payload: EmailQueueItemPayload;
  status: 'pending' | 'sent' | 'failed';
  attempts: number;
  error: string;
  retryable: boolean;
}

interface InternalQueueJob {
  jobId: string;
  accessToken: string;
  senderEmail: string;
  senderName: string;
  replyTo?: string;
  rateConfig: EmailQueueRateConfig;
  totalExpected: number;
  inputFinalized: boolean;
  status: EmailQueueJobStatus;
  items: InternalQueueItem[];
  sentIds: string[];
  currentRecipient: string;
  lastError: string;
  cooldownUntil: number | null;
  createdAt: number;
  updatedAt: number;
  workerPromise: Promise<void> | null;
}

function sleepMs(ms: number): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export class EmailQueueManager {
  private jobs = new Map<string, InternalQueueJob>();
  private dispatcher: QueueSendDispatcher;

  constructor(dispatcher: QueueSendDispatcher = defaultGmailRestDispatcher) {
    this.dispatcher = dispatcher;
  }

  public createJob(params: {
    accessToken: string;
    senderEmail: string;
    senderName: string;
    replyTo?: string;
    totalExpected: number;
    ratePreset?: EmailQueueRatePreset;
  }): EmailQueueJobSnapshot {
    this.pruneExpiredJobs();
    const ratePreset: EmailQueueRatePreset =
      params.ratePreset && EMAIL_QUEUE_RATE_CONFIGS[params.ratePreset]
        ? params.ratePreset
        : 'balanced';
    const rateConfig = EMAIL_QUEUE_RATE_CONFIGS[ratePreset];
    const jobId = `jq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const now = Date.now();
    const job: InternalQueueJob = {
      jobId,
      accessToken: params.accessToken,
      senderEmail: (params.senderEmail || '').trim(),
      senderName: (params.senderName || '').trim() || 'Zephyr 2026',
      replyTo: params.replyTo?.trim() || undefined,
      rateConfig,
      totalExpected: Math.max(0, Math.floor(params.totalExpected || 0)),
      inputFinalized: false,
      status: 'queued',
      items: [],
      sentIds: [],
      currentRecipient: '',
      lastError: '',
      cooldownUntil: null,
      createdAt: now,
      updatedAt: now,
      workerPromise: null,
    };
    this.jobs.set(jobId, job);
    return this.toSnapshot(job);
  }

  public enqueueItems(
    jobId: string,
    items: EmailQueueItemPayload[],
    finalize = false
  ): EmailQueueJobSnapshot | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;

    const existingIds = new Set(job.items.map((it) => it.payload.id));
    for (const rawItem of items) {
      if (!rawItem?.id || !rawItem?.to || existingIds.has(rawItem.id)) continue;
      existingIds.add(rawItem.id);
      job.items.push({
        payload: rawItem,
        status: 'pending',
        attempts: 0,
        error: '',
        retryable: true,
      });
    }
    if (job.totalExpected < job.items.length) {
      job.totalExpected = job.items.length;
    }
    if (finalize) {
      job.inputFinalized = true;
    }
    job.updatedAt = Date.now();

    if (
      job.status !== 'paused' &&
      job.status !== 'cancelled' &&
      job.status !== 'auth_required' &&
      job.status !== 'quota_paused'
    ) {
      this.ensureWorkerRunning(job);
    }

    return this.toSnapshot(job);
  }

  public finalizeInput(jobId: string): EmailQueueJobSnapshot | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    job.inputFinalized = true;
    job.totalExpected = Math.max(job.totalExpected, job.items.length);
    job.updatedAt = Date.now();
    this.ensureWorkerRunning(job);
    return this.toSnapshot(job);
  }

  public updateTokenAndResume(jobId: string, accessToken: string, senderEmail?: string): EmailQueueJobSnapshot | null {
    const job = this.jobs.get(jobId);
    if (!job || !accessToken.trim()) return null;
    job.accessToken = accessToken.trim();
    if (senderEmail && senderEmail.trim()) {
      job.senderEmail = senderEmail.trim();
    }
    if (job.status === 'auth_required' || job.status === 'paused' || job.status === 'quota_paused') {
      job.status = 'running';
      job.lastError = '';
      job.cooldownUntil = null;
    }
    job.updatedAt = Date.now();
    this.ensureWorkerRunning(job);
    return this.toSnapshot(job);
  }

  public pauseJob(jobId: string): EmailQueueJobSnapshot | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    if (job.status === 'running' || job.status === 'queued' || job.status === 'cooling_down') {
      job.status = 'paused';
      job.cooldownUntil = null;
      job.updatedAt = Date.now();
    }
    return this.toSnapshot(job);
  }

  public resumeJob(jobId: string): EmailQueueJobSnapshot | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    if (job.status === 'paused' || job.status === 'cooling_down') {
      job.status = 'running';
      job.cooldownUntil = null;
      job.updatedAt = Date.now();
      this.ensureWorkerRunning(job);
    }
    return this.toSnapshot(job);
  }

  public retryFailedItems(jobId: string): EmailQueueJobSnapshot | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    let resetCount = 0;
    for (const item of job.items) {
      if (item.status === 'failed' && item.retryable) {
        item.status = 'pending';
        item.attempts = 0;
        item.error = '';
        resetCount++;
      }
    }
    if (resetCount > 0) {
      job.status = 'running';
      job.lastError = '';
      job.cooldownUntil = null;
      job.updatedAt = Date.now();
      this.ensureWorkerRunning(job);
    }
    return this.toSnapshot(job);
  }

  public cancelJob(jobId: string): EmailQueueJobSnapshot | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    job.status = 'cancelled';
    job.cooldownUntil = null;
    job.inputFinalized = true;
    for (const item of job.items) {
      if (item.status === 'pending') {
        item.payload.page1Base64 = '';
        item.payload.page2Base64 = '';
      }
    }
    job.updatedAt = Date.now();
    return this.toSnapshot(job);
  }

  public getJobSnapshot(jobId: string, sentSinceIndex = 0): (EmailQueueJobSnapshot & { newSentIds: string[]; nextSentCursor: number }) | null {
    const job = this.jobs.get(jobId);
    if (!job) return null;
    const snapshot = this.toSnapshot(job);
    const safeIdx = Math.max(0, Math.min(sentSinceIndex, job.sentIds.length));
    return {
      ...snapshot,
      newSentIds: job.sentIds.slice(safeIdx),
      nextSentCursor: job.sentIds.length,
    };
  }

  private toSnapshot(job: InternalQueueJob): EmailQueueJobSnapshot {
    let pendingCount = 0;
    let sentCount = 0;
    let failedCount = 0;
    const failures: EmailQueueFailureRecord[] = [];

    for (const item of job.items) {
      if (item.status === 'pending') pendingCount++;
      else if (item.status === 'sent') sentCount++;
      else {
        failedCount++;
        if (failures.length < 100) {
          failures.push({
            id: item.payload.id,
            uniqueCode: item.payload.uniqueCode,
            to: item.payload.to,
            error: item.error,
            retryable: item.retryable,
            attempts: item.attempts,
          });
        }
      }
    }

    const processedCount = sentCount + failedCount;
    const totalForBatchCalc = Math.max(job.totalExpected, job.items.length, 1);
    const totalBatches = Math.max(1, Math.ceil(totalForBatchCalc / job.rateConfig.batchSize));
    const currentBatch = Math.min(
      totalBatches,
      Math.floor(processedCount / job.rateConfig.batchSize) + 1
    );

    return {
      jobId: job.jobId,
      status: job.status,
      senderEmail: job.senderEmail,
      senderName: job.senderName,
      ratePreset: job.rateConfig.preset,
      batchSize: job.rateConfig.batchSize,
      totalExpected: Math.max(job.totalExpected, job.items.length),
      enqueuedCount: job.items.length,
      inputFinalized: job.inputFinalized,
      pendingCount,
      processedCount,
      sentCount,
      failedCount,
      currentBatch,
      totalBatches,
      currentRecipient: job.currentRecipient,
      lastError: job.lastError,
      cooldownUntil: job.cooldownUntil,
      sentIds: job.sentIds.slice(),
      failures,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    };
  }

  private ensureWorkerRunning(job: InternalQueueJob): void {
    if (job.workerPromise) return;
    if (
      job.status === 'paused' ||
      job.status === 'cancelled' ||
      job.status === 'auth_required' ||
      job.status === 'quota_paused' ||
      job.status === 'completed'
    ) {
      return;
    }

    job.status = 'running';
    job.workerPromise = this.runJobWorker(job).finally(() => {
      job.workerPromise = null;
      job.updatedAt = Date.now();
    });
  }

  private async runJobWorker(job: InternalQueueJob): Promise<void> {
    let sentInCurrentBatch = 0;

    while (true) {
      if (
        job.status === 'paused' ||
        job.status === 'cancelled' ||
        job.status === 'auth_required' ||
        job.status === 'quota_paused'
      ) {
        return;
      }

      const nextBatchItems = job.items
        .filter((it) => it.status === 'pending')
        .slice(0, job.rateConfig.batchSize);

      if (nextBatchItems.length === 0) {
        if (job.inputFinalized) {
          job.status = 'completed';
          job.currentRecipient = '';
          job.cooldownUntil = null;
          job.updatedAt = Date.now();
          return;
        }
        // Still streaming items from client — wait briefly for the next chunk
        await sleepMs(150);
        if (job.items.every((it) => it.status !== 'pending') && job.inputFinalized) {
          job.status = 'completed';
          job.currentRecipient = '';
          job.cooldownUntil = null;
          job.updatedAt = Date.now();
          return;
        }
        continue;
      }

      const concurrency = Math.max(1, job.rateConfig.concurrency);
      let cursor = 0;

      const isJobHalted = (): boolean =>
        job.status === 'paused' ||
        job.status === 'cancelled' ||
        job.status === 'auth_required' ||
        job.status === 'quota_paused';

      const waitIfCoolingDown = async (): Promise<boolean> => {
        if (job.status === 'cooling_down' && job.cooldownUntil) {
          const waitMs = Math.min(Math.max(job.cooldownUntil - Date.now(), 50), 2000);
          await sleepMs(waitMs);
          if (job.status === 'cooling_down' && job.cooldownUntil && Date.now() >= job.cooldownUntil) {
            job.status = 'running';
            job.cooldownUntil = null;
            job.updatedAt = Date.now();
          }
          return true;
        }
        return false;
      };

      const processWorker = async (): Promise<void> => {
        while (cursor < nextBatchItems.length) {
          if (await waitIfCoolingDown()) continue;
          if (isJobHalted()) return;

          const item = nextBatchItems[cursor++];
          if (!item || item.status !== 'pending') continue;

          while (item.status === 'pending') {
            if (await waitIfCoolingDown()) continue;
            if (isJobHalted()) return;

            job.currentRecipient = item.payload.to;
            job.updatedAt = Date.now();

            const raw = buildGmailRawMessage({
              to: item.payload.to,
              from: job.senderEmail || undefined,
              senderName: job.senderName || undefined,
              replyTo: job.replyTo,
              subject: item.payload.subject,
              textBody: item.payload.textBody,
              htmlBody: item.payload.htmlBody,
              inlineImages: [
                {
                  cid: 'zephyr-page-1',
                  filename: `${item.payload.uniqueCode}_Page1.jpg`,
                  mimeType: 'image/jpeg',
                  base64: item.payload.page1Base64,
                },
                {
                  cid: 'zephyr-page-2',
                  filename: `${item.payload.uniqueCode}_Page2.jpg`,
                  mimeType: 'image/jpeg',
                  base64: item.payload.page2Base64,
                },
              ],
            });

            const result = await this.dispatcher({
              accessToken: job.accessToken,
              raw,
              to: item.payload.to,
              uniqueCode: item.payload.uniqueCode,
            });

            if (result.ok) {
              item.status = 'sent';
              item.error = '';
              // Free large inline image buffers immediately after successful delivery
              item.payload.page1Base64 = '';
              item.payload.page2Base64 = '';
              job.sentIds.push(item.payload.id);
              sentInCurrentBatch++;
              job.updatedAt = Date.now();

              if (job.rateConfig.delayBetweenEmailsMs > 0) {
                await sleepMs(job.rateConfig.delayBetweenEmailsMs);
              }
              break;
            }

            const classified = result.networkError
              ? {
                  kind: 'transient' as const,
                  retryAfterMs: Math.min(2000 * (item.attempts + 1), 15_000),
                  message: result.networkError,
                }
              : classifyGmailHttpError(result.status, result.body, result.retryAfter, item.attempts);

            if (classified.kind === 'ok') {
              break;
            }

            if (classified.kind === 'auth') {
              job.status = 'auth_required';
              job.lastError = classified.message;
              job.updatedAt = Date.now();
              return;
            }

            if (classified.kind === 'daily_quota') {
              job.status = 'quota_paused';
              job.lastError = classified.message;
              job.updatedAt = Date.now();
              return;
            }

            if (
              (classified.kind === 'rate_limit' || classified.kind === 'transient') &&
              item.attempts < 4
            ) {
              item.attempts += 1;
              item.error = classified.message;
              job.lastError = classified.message;
              job.status = 'cooling_down';
              job.cooldownUntil = Date.now() + classified.retryAfterMs;
              job.updatedAt = Date.now();

              await sleepMs(classified.retryAfterMs);

              if (job.status === 'cooling_down') {
                job.status = 'running';
                job.cooldownUntil = null;
                job.updatedAt = Date.now();
              }
              continue;
            }

            item.attempts += 1;
            item.status = 'failed';
            item.retryable = classified.kind !== 'permanent';
            item.error = classified.message;
            job.lastError = classified.message;
            item.payload.page1Base64 = '';
            item.payload.page2Base64 = '';
            job.updatedAt = Date.now();
            break;
          }
        }
      };

      await Promise.all(
        Array.from({ length: Math.min(concurrency, nextBatchItems.length) }, () =>
          processWorker()
        )
      );

      if (
        job.status === 'running' &&
        sentInCurrentBatch > 0 &&
        job.rateConfig.delayBetweenBatchesMs > 0 &&
        job.items.some((it) => it.status === 'pending')
      ) {
        sentInCurrentBatch = 0;
        await sleepMs(job.rateConfig.delayBetweenBatchesMs);
      }
    }
  }

  private pruneExpiredJobs(): void {
    const cutoff = Date.now() - 6 * 60 * 60 * 1000;
    for (const [id, job] of this.jobs.entries()) {
      if (job.updatedAt < cutoff && job.status !== 'running' && job.status !== 'cooling_down') {
        this.jobs.delete(id);
      }
    }
  }
}
