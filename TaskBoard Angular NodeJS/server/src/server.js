import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { createStore } from './db.js';
import { DEMO_EMAIL, DEMO_PASSWORD, seedIfEmpty } from './seed.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const DB_FILE = process.env.DB_FILE || path.join(root, '..', 'data', 'db.json');

let secret = process.env.JWT_SECRET;
if (!secret) {
  if (process.env.NODE_ENV === 'production') {
    console.error('JWT_SECRET must be set in production');
    process.exit(1);
  }
  secret = 'dev-only-secret-change-me';
  console.warn('JWT_SECRET not set, using a development secret');
}

const store = createStore(DB_FILE);
if (await seedIfEmpty(store)) {
  console.log(`Seeded demo account: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

const app = createApp({
  store,
  secret,
  clientDir: path.join(root, '..', '..', 'client', 'dist', 'client', 'browser'),
});

app.listen(PORT, () => {
  console.log(`TaskBoard API listening on http://localhost:${PORT}`);
});
