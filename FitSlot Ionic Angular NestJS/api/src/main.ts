import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { AppModule } from './app.module.js';
import { configureApp } from './setup.js';

async function bootstrap() {
  const log = new Logger('Bootstrap');
  let jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    if (process.env.NODE_ENV === 'production')
      throw new Error('JWT_SECRET must be set in production');
    jwtSecret = 'dev-only-secret-change-me';
    log.warn('JWT_SECRET is not set; using a development secret');
  }
  const database =
    process.env.DB_PATH ?? join(process.cwd(), 'data', 'fitslot.db');
  if (database !== ':memory:')
    mkdirSync(join(database, '..'), { recursive: true });

  const app = await NestFactory.create(
    AppModule.forRoot({
      database,
      jwtSecret,
      seed: process.env.SEED_DEMO !== 'false',
    }),
  );
  configureApp(app);
  const port = Number(process.env.PORT ?? 3000);
  await app.listen(port, '0.0.0.0');
  log.log(
    `FitSlot API on http://localhost:${port}/api, docs at http://localhost:${port}/api/docs`,
  );
}

void bootstrap();
