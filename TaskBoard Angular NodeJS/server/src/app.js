import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { authRoutes, requireAuth } from './auth.js';
import { boardRoutes } from './boards.js';
import { HttpError } from './errors.js';

/**
 * Builds the Express app. Kept separate from server.js so tests can create an
 * app with an in-memory store and no open port.
 */
export function createApp({ store, secret, clientDir } = {}) {
  if (!store) throw new Error('createApp needs a store');
  if (!secret) throw new Error('createApp needs a JWT secret');

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes(store, secret));
  app.use('/api', requireAuth(store, secret), boardRoutes(store));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));

  // In production, serve the built Angular app and let it handle its own routes.
  if (clientDir && fs.existsSync(path.join(clientDir, 'index.html'))) {
    app.use(express.static(clientDir));
    app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(clientDir, 'index.html')));
  }

  // Express 5 forwards errors from async handlers here automatically.
  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });

  return app;
}
