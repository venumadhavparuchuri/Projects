import { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import * as bcrypt from 'bcryptjs';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { ClassSession, ClassType, Coach } from '../src/classes/entities.js';
import { Clock, HOUR } from '../src/common/clock.js';
import { Tx } from '../src/common/tx.js';
import { configureApp } from '../src/setup.js';
import { Role, User } from '../src/users/user.entity.js';

/** A clock the tests can move. */
export class FakeClock extends Clock {
  current = new Date('2026-06-01T08:00:00Z');
  now() {
    return new Date(this.current);
  }
  advance(ms: number) {
    this.current = new Date(this.current.getTime() + ms);
  }
}

export interface Ctx {
  app: INestApplication;
  http: ReturnType<typeof request>;
  db: DataSource;
  clock: FakeClock;
  jwt: JwtService;
  /** Creates a user directly in the database and returns an Authorization header for them. */
  user(
    name: string,
    role?: Role,
  ): Promise<{ id: number; auth: { Authorization: string } }>;
  /** Creates a class session starting `hoursFromNow` hours after the fake clock's time. */
  session(
    opts?: Partial<{
      hoursFromNow: number;
      capacity: number;
      durationMinutes: number;
      room: string;
    }>,
  ): Promise<ClassSession>;
}

let passwordHash: string;

export async function createApp(rateLimit = 10_000): Promise<Ctx> {
  passwordHash ??= await bcrypt.hash('password123', 4);
  const clock = new FakeClock();
  const moduleRef = await Test.createTestingModule({
    imports: [
      AppModule.forRoot({
        database: ':memory:',
        jwtSecret: 'test-secret',
        seed: false,
        rateLimit,
      }),
    ],
  })
    .overrideProvider(Clock)
    .useValue(clock)
    .compile();

  const app = configureApp(moduleRef.createNestApplication(), { docs: false });
  await app.init();
  const db = app.get(DataSource);
  const jwt = app.get(JwtService);
  // Test fixtures write through the same queue as the app, like any other writer.
  const tx = app.get(Tx);

  const yoga = await db.getRepository(ClassType).save({
    name: 'Yoga',
    description: 'Stretch',
    intensity: 'low',
    color: '#8B5CF6',
  });
  const coach = await db
    .getRepository(Coach)
    .save({ name: 'Priya', bio: 'Yoga coach' });
  const coach2 = await db
    .getRepository(Coach)
    .save({ name: 'Marcus', bio: 'Strength coach' });
  let count = 0;

  return {
    app,
    http: request(app.getHttpServer()),
    db,
    clock,
    jwt,
    async user(name, role = 'member') {
      const u = await tx.run((m) =>
        m.getRepository(User).save({
          name,
          email: `${name.toLowerCase().replace(/\s+/g, '.')}@test.dev`,
          passwordHash,
          role,
        }),
      );
      const token = await jwt.signAsync({
        sub: u.id,
        email: u.email,
        role: u.role,
      });
      return { id: u.id, auth: { Authorization: `Bearer ${token}` } };
    },
    async session(opts = {}) {
      count++;
      return tx.run((m) =>
        m.getRepository(ClassSession).save({
          classType: yoga,
          coach: count % 2 ? coach : coach2,
          startsAt: new Date(
            clock.now().getTime() + (opts.hoursFromNow ?? 24) * HOUR,
          ),
          durationMinutes: opts.durationMinutes ?? 60,
          capacity: opts.capacity ?? 10,
          room: opts.room ?? `Room ${count}`,
        }),
      );
    },
  };
}
