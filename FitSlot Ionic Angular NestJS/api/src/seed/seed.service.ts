import { Injectable, Logger } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import * as bcrypt from 'bcryptjs';
import { DataSource } from 'typeorm';
import { Booking } from '../bookings/booking.entity.js';
import { ClassSession, ClassType, Coach } from '../classes/entities.js';
import { User } from '../users/user.entity.js';

export const DEMO_MEMBER = { email: 'demo@fitslot.dev', password: 'demo12345' };
export const DEMO_STAFF = {
  email: 'coach@fitslot.dev',
  password: 'coach12345',
};

const CLASS_TYPES: Omit<ClassType, 'id'>[] = [
  {
    name: 'Vinyasa Yoga',
    description:
      'Flowing sequences that build strength, balance and flexibility.',
    intensity: 'low',
    color: '#8B5CF6',
  },
  {
    name: 'HIIT Burn',
    description: 'Short, intense intervals of cardio and bodyweight strength.',
    intensity: 'high',
    color: '#EF4444',
  },
  {
    name: 'Spin',
    description: 'Indoor cycling to energising music, with hills and sprints.',
    intensity: 'high',
    color: '#F97316',
  },
  {
    name: 'Pilates Core',
    description: 'Controlled movements for core strength and posture.',
    intensity: 'medium',
    color: '#06B6D4',
  },
  {
    name: 'Strength Lab',
    description: 'Coached barbell and dumbbell training in small groups.',
    intensity: 'medium',
    color: '#3B82F6',
  },
  {
    name: 'Boxing Fit',
    description: 'Pad work, footwork and conditioning. Gloves provided.',
    intensity: 'high',
    color: '#DC2626',
  },
  {
    name: 'Mobility & Stretch',
    description: 'Slow-paced mobility work to recover and move better.',
    intensity: 'low',
    color: '#10B981',
  },
];

const COACHES: Omit<Coach, 'id'>[] = [
  {
    name: 'Priya Sharma',
    bio: 'Yoga and mobility coach, 10 years of teaching.',
  },
  { name: 'Marcus Lee', bio: 'Strength and conditioning coach.' },
  {
    name: 'Elena Garcia',
    bio: 'Spin and HIIT instructor, former track cyclist.',
  },
  { name: 'Tom Becker', bio: 'Boxing coach and Pilates instructor.' },
];

// [hour, minute, class index, coach index, room, capacity, duration] for each time slot of the day
const DAILY: [number, number, number, number, string, number, number][] = [
  [7, 0, 0, 0, 'Studio A', 16, 60],
  [7, 15, 2, 2, 'Spin Room', 20, 45],
  [12, 15, 1, 2, 'Studio B', 14, 30],
  [17, 30, 4, 1, 'Weights Room', 8, 60],
  [18, 30, 5, 3, 'Studio B', 12, 45],
  [19, 30, 3, 3, 'Studio A', 10, 50],
];

/** Fills an empty database with demo data: a week of classes, staff and members, and some bookings. */
@Injectable()
export class SeedService {
  private readonly log = new Logger('Seed');

  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async seedIfEmpty(now = new Date()) {
    if (await this.db.getRepository(User).count()) return false;
    await this.db.transaction(async (m) => {
      const hash = (p: string) => bcrypt.hash(p, 10);
      await m.save(
        m.create(User, {
          name: 'Sam Rivera',
          email: DEMO_STAFF.email,
          passwordHash: await hash(DEMO_STAFF.password),
          role: 'admin',
        }),
      );
      const demo = await m.save(
        m.create(User, {
          name: 'Jordan Demo',
          email: DEMO_MEMBER.email,
          passwordHash: await hash(DEMO_MEMBER.password),
          role: 'member',
        }),
      );
      const memberHash = await hash('member12345');
      const members = await m.save(
        Array.from({ length: 24 }, (_, i) =>
          m.create(User, {
            name: `Member ${i + 1}`,
            email: `member${i + 1}@fitslot.dev`,
            passwordHash: memberHash,
          }),
        ),
      );

      const types = await m.save(
        CLASS_TYPES.map((t) => m.create(ClassType, t)),
      );
      const coaches = await m.save(COACHES.map((c) => m.create(Coach, c)));

      // Classes from 7 days ago (for history) to 7 days ahead.
      const sessions: ClassSession[] = [];
      for (let day = -7; day <= 7; day++) {
        const date = new Date(
          now.getFullYear(),
          now.getMonth(),
          now.getDate() + day,
        );
        DAILY.forEach(([h, min, ti, ci, room, capacity, duration], slot) => {
          // Swap in mobility on weekends' first slot, so the week isn't identical every day.
          const typeIndex = date.getDay() % 6 === 0 && slot === 0 ? 6 : ti;
          sessions.push(
            m.create(ClassSession, {
              classType: types[typeIndex],
              coach: coaches[typeIndex === 6 ? 0 : ci],
              startsAt: new Date(
                date.getFullYear(),
                date.getMonth(),
                date.getDate(),
                h,
                min,
              ),
              durationMinutes: duration,
              capacity,
              room,
            }),
          );
        });
      }
      await m.save(sessions);

      // Deterministic "random" fill levels: some classes nearly empty, some full with a waitlist.
      let seed = 7;
      const rand = () =>
        (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
      const bookings: Booking[] = [];
      for (const s of sessions) {
        const past = s.startsAt < now;
        const fill = rand();
        const target =
          fill > 0.75
            ? s.capacity + 3
            : Math.floor(s.capacity * (0.2 + fill * 0.7));
        const pool = [...members].sort(() => rand() - 0.5);
        for (let i = 0; i < Math.min(target, pool.length); i++) {
          const status =
            i < s.capacity
              ? past
                ? rand() < 0.85
                  ? 'attended'
                  : 'confirmed'
                : 'confirmed'
              : 'waitlisted';
          bookings.push(
            m.create(Booking, {
              user: pool[i],
              session: s,
              status,
              createdAt: new Date(s.startsAt.getTime() - (10 - i) * 3600_000),
            }),
          );
        }
      }
      // The demo member's history and a couple of upcoming bookings.
      const demoPast = sessions
        .filter((s) => s.startsAt < now)
        .filter((_, i) => i % 5 === 0)
        .slice(-6);
      for (const s of demoPast)
        bookings.push(
          m.create(Booking, {
            user: demo,
            session: s,
            status: 'attended',
            checkedInAt: s.startsAt,
          }),
        );
      await m.save(bookings);
    });
    this.log.log(
      `Seeded demo data. Member: ${DEMO_MEMBER.email} / ${DEMO_MEMBER.password}, staff: ${DEMO_STAFF.email} / ${DEMO_STAFF.password}`,
    );
    return true;
  }
}
