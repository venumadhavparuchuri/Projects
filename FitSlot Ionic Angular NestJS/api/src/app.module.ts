import { Module, OnApplicationBootstrap } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from './auth/auth.module.js';
import { Booking } from './bookings/booking.entity.js';
import { BookingsModule } from './bookings/bookings.module.js';
import { ClassesModule } from './classes/classes.module.js';
import { ClassSession, ClassType, Coach } from './classes/entities.js';
import { CommonModule } from './common/common.module.js';
import { JwtAuthGuard, RolesGuard } from './common/guards.js';
import { HealthController } from './health.controller.js';
import { Notification } from './notifications/notification.entity.js';
import { NotificationsModule } from './notifications/notifications.module.js';
import { SeedService } from './seed/seed.service.js';
import { User } from './users/user.entity.js';

export interface AppOptions {
  /** SQLite database file, or ":memory:" for an in-memory database (tests). */
  database: string;
  jwtSecret: string;
  seed: boolean;
  /** Requests per minute per client before the API answers 429. */
  rateLimit?: number;
}

export const ENTITIES = [
  User,
  ClassType,
  Coach,
  ClassSession,
  Booking,
  Notification,
];

@Module({})
export class AppModule implements OnApplicationBootstrap {
  private static options: AppOptions;

  constructor(private readonly seeder: SeedService) {}

  static forRoot(options: AppOptions) {
    AppModule.options = options;
    return {
      module: AppModule,
      imports: [
        TypeOrmModule.forRoot({
          // sql.js is SQLite compiled to WebAssembly: no native build step, so `npm install`
          // works the same on Windows, macOS and Linux. With a file path it saves after each write.
          type: 'sqljs',
          ...(options.database === ':memory:'
            ? {}
            : { location: options.database, autoSave: true }),
          entities: ENTITIES,
          // Fine for a demo. A production deployment would use migrations instead.
          synchronize: true,
        }),
        TypeOrmModule.forFeature(ENTITIES),
        JwtModule.register({
          global: true,
          secret: options.jwtSecret,
          signOptions: { expiresIn: '7d' },
        }),
        ThrottlerModule.forRoot([
          { ttl: 60_000, limit: options.rateLimit ?? 120 },
        ]),
        CommonModule,
        AuthModule,
        NotificationsModule,
        BookingsModule,
        ClassesModule,
      ],
      controllers: [HealthController],
      providers: [
        SeedService,
        // Order matters: rate limit, then authenticate, then check roles.
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useClass: JwtAuthGuard },
        { provide: APP_GUARD, useClass: RolesGuard },
      ],
    };
  }

  async onApplicationBootstrap() {
    if (AppModule.options.seed) await this.seeder.seedIfEmpty();
  }
}
