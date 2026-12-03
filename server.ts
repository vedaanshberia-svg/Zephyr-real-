import express from 'express';
import type { Request, Response } from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  EmailQueueManager,
  type EmailQueueItemPayload,
  type EmailQueueRatePreset,
} from './src/lib/emailQueueWorker.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const emailQueueManager = new EmailQueueManager();

function extractBearerToken(req: Request): string {
  const authHeader = String(req.headers.authorization || '').trim();
  const match = /^Bearer\s+(.+)$/i.exec(authHeader);
  return match ? match[1].trim() : '';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', service: 'zephyr-2026', storage: 'firebase-firestore' });
  });

  const queueJsonParser = express.json({ limit: '30mb' });

  app.post('/api/email-queue/jobs', queueJsonParser, (req: Request, res: Response) => {
    const accessToken = extractBearerToken(req);
    if (!accessToken) {
      return res.status(401).json({ error: 'Missing Gmail OAuth Bearer token.' });
    }
    const body = (req.body || {}) as {
      senderEmail?: string;
      senderName?: string;
      replyTo?: string;
      totalExpected?: number;
      ratePreset?: EmailQueueRatePreset;
    };
    const snapshot = emailQueueManager.createJob({
      accessToken,
      senderEmail: typeof body.senderEmail === 'string' ? body.senderEmail : '',
      senderName: typeof body.senderName === 'string' ? body.senderName : 'Zephyr 2026',
      replyTo: typeof body.replyTo === 'string' ? body.replyTo : undefined,
      totalExpected: Number(body.totalExpected || 0),
      ratePreset: body.ratePreset,
    });
    return res.status(201).json({ job: snapshot });
  });

  app.post('/api/email-queue/jobs/:jobId/items', queueJsonParser, (req: Request, res: Response) => {
    const body = (req.body || {}) as {
      items?: EmailQueueItemPayload[];
      finalize?: boolean;
    };
    const items = Array.isArray(body.items) ? body.items : [];
    const snapshot = emailQueueManager.enqueueItems(
      req.params.jobId,
      items,
      Boolean(body.finalize)
    );
    if (!snapshot) {
      return res.status(404).json({ error: 'Email queue job not found.' });
    }
    return res.json({ job: snapshot });
  });

  app.post('/api/email-queue/jobs/:jobId/finalize', queueJsonParser, (req: Request, res: Response) => {
    const snapshot = emailQueueManager.finalizeInput(req.params.jobId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Email queue job not found.' });
    }
    return res.json({ job: snapshot });
  });

  app.post('/api/email-queue/jobs/:jobId/token', queueJsonParser, (req: Request, res: Response) => {
    const accessToken = extractBearerToken(req);
    if (!accessToken) {
      return res.status(401).json({ error: 'Missing refreshed Gmail OAuth Bearer token.' });
    }
    const body = (req.body || {}) as { senderEmail?: string };
    const snapshot = emailQueueManager.updateTokenAndResume(
      req.params.jobId,
      accessToken,
      typeof body.senderEmail === 'string' ? body.senderEmail : undefined
    );
    if (!snapshot) {
      return res.status(404).json({ error: 'Email queue job not found.' });
    }
    return res.json({ job: snapshot });
  });

  app.post('/api/email-queue/jobs/:jobId/pause', (_req: Request, res: Response) => {
    const snapshot = emailQueueManager.pauseJob(_req.params.jobId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Email queue job not found.' });
    }
    return res.json({ job: snapshot });
  });

  app.post('/api/email-queue/jobs/:jobId/resume', (_req: Request, res: Response) => {
    const snapshot = emailQueueManager.resumeJob(_req.params.jobId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Email queue job not found.' });
    }
    return res.json({ job: snapshot });
  });

  app.post('/api/email-queue/jobs/:jobId/retry-failed', (_req: Request, res: Response) => {
    const snapshot = emailQueueManager.retryFailedItems(_req.params.jobId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Email queue job not found.' });
    }
    return res.json({ job: snapshot });
  });

  app.post('/api/email-queue/jobs/:jobId/cancel', (_req: Request, res: Response) => {
    const snapshot = emailQueueManager.cancelJob(_req.params.jobId);
    if (!snapshot) {
      return res.status(404).json({ error: 'Email queue job not found.' });
    }
    return res.json({ job: snapshot });
  });

  app.get('/api/email-queue/jobs/:jobId', (req: Request, res: Response) => {
    const sentSince = Number(req.query.sentSince || 0);
    const snapshot = emailQueueManager.getJobSnapshot(
      req.params.jobId,
      Number.isFinite(sentSince) && sentSince > 0 ? Math.floor(sentSince) : 0
    );
    if (!snapshot) {
      return res.status(404).json({ error: 'Email queue job not found.' });
    }
    // Strip full sentIds array on polling responses when cursor is used to keep 3,000+ polling ultra-fast
    const { sentIds: _fullSentIds, ...compactSnapshot } = snapshot;
    return res.json({ job: compactSnapshot });
  });

  const server = http.createServer(app);

  const distIndexFile = path.resolve(__dirname, 'dist', 'index.html');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' && fs.existsSync(distIndexFile));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server },
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        return res.status(404).json({ error: 'API route not found.' });
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        return res.sendFile(indexFile);
      }
      return res.status(404).send('Build output not found.');
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Zephyr 2026 server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
