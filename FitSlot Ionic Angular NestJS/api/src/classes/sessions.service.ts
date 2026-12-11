import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { Between, DataSource, In } from 'typeorm';
import { ACTIVE_STATUSES, Booking } from '../bookings/booking.entity.js';
import { Clock, HOUR, MINUTE } from '../common/clock.js';
import { Tx } from '../common/tx.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { CreateSessionDto } from './dto/session.dto.js';
import { ClassSession, ClassType, Coach } from './entities.js';

@Injectable()
export class SessionsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly tx: Tx,
    private readonly clock: Clock,
    private readonly notifications: NotificationsService,
  ) {}

  /** The timetable between two dates, with spots left and the caller's own booking for each class. */
  async schedule(userId: number, from?: Date, to?: Date) {
    const start = from ?? this.clock.now();
    const end = to ?? new Date(start.getTime() + 7 * 24 * HOUR);
    if (end <= start)
      throw new BadRequestException('"to" must be after "from"');
    if (end.getTime() - start.getTime() > 31 * 24 * HOUR)
      throw new BadRequestException('Ask for at most 31 days at a time');

    const sessions = await this.db.getRepository(ClassSession).find({
      where: { startsAt: Between(start, end) },
      order: { startsAt: 'ASC' },
    });
    if (!sessions.length) return [];

    const ids = sessions.map((s) => s.id);
    const counts = await this.db
      .getRepository(Booking)
      .createQueryBuilder('b')
      .select('b.sessionId', 'sessionId')
      .addSelect(
        "SUM(CASE WHEN b.status IN ('confirmed', 'attended') THEN 1 ELSE 0 END)",
        'booked',
      )
      .addSelect(
        "SUM(CASE WHEN b.status = 'waitlisted' THEN 1 ELSE 0 END)",
        'waitlisted',
      )
      .where('b.sessionId IN (:...ids)', { ids })
      .groupBy('b.sessionId')
      .getRawMany<{ sessionId: number; booked: number; waitlisted: number }>();
    const bySession = new Map(counts.map((c) => [Number(c.sessionId), c]));

    const mine = await this.db.getRepository(Booking).find({
      where: {
        user: { id: userId },
        session: { id: In(ids) },
        status: In([...ACTIVE_STATUSES, 'attended']),
      },
      relations: { session: true },
    });
    const myBySession = new Map(mine.map((b) => [b.session.id, b]));

    return sessions.map((s) => {
      const c = bySession.get(s.id);
      const booked = Number(c?.booked ?? 0);
      const my = myBySession.get(s.id);
      return {
        id: s.id,
        name: s.classType.name,
        description: s.classType.description,
        intensity: s.classType.intensity,
        color: s.classType.color,
        coach: s.coach.name,
        startsAt: s.startsAt,
        durationMinutes: s.durationMinutes,
        room: s.room,
        capacity: s.capacity,
        spotsLeft: Math.max(s.capacity - booked, 0),
        waitlisted: Number(c?.waitlisted ?? 0),
        cancelled: s.cancelled,
        myBooking: my ? { id: my.id, status: my.status } : null,
      };
    });
  }

  classTypes() {
    return this.db.getRepository(ClassType).find({ order: { name: 'ASC' } });
  }

  coaches() {
    return this.db.getRepository(Coach).find({ order: { name: 'ASC' } });
  }

  /** Staff: schedule a class. Rejects times in the past and double-booked rooms or coaches. */
  create(dto: CreateSessionDto) {
    return this.tx.run(async (m) => {
      if (dto.startsAt <= this.clock.now())
        throw new BadRequestException(
          'Classes must be scheduled in the future',
        );
      const classType = await m.findOneBy(ClassType, { id: dto.classTypeId });
      const coach = await m.findOneBy(Coach, { id: dto.coachId });
      if (!classType) throw new NotFoundException('Class type not found');
      if (!coach) throw new NotFoundException('Coach not found');

      const end = new Date(
        dto.startsAt.getTime() + dto.durationMinutes * MINUTE,
      );
      // Look a few hours either side, then check the exact overlap in code.
      const nearby = await m.find(ClassSession, {
        where: {
          cancelled: false,
          startsAt: Between(new Date(dto.startsAt.getTime() - 4 * HOUR), end),
        },
      });
      for (const s of nearby) {
        const sEnd = new Date(
          s.startsAt.getTime() + s.durationMinutes * MINUTE,
        );
        if (s.startsAt < end && sEnd > dto.startsAt) {
          if (s.room.toLowerCase() === dto.room.trim().toLowerCase()) {
            throw new ConflictException(
              `${s.room} is already in use by ${s.classType.name} at that time`,
            );
          }
          if (s.coach.id === coach.id)
            throw new ConflictException(
              `${coach.name} is already teaching ${s.classType.name} at that time`,
            );
        }
      }
      return m.save(
        m.create(ClassSession, {
          classType,
          coach,
          startsAt: dto.startsAt,
          durationMinutes: dto.durationMinutes,
          capacity: dto.capacity,
          room: dto.room.trim(),
        }),
      );
    });
  }

  /** Staff: cancel a class. Every booking is cancelled and the members are notified. */
  cancel(sessionId: number) {
    return this.tx.run(async (m) => {
      const session = await m.findOneBy(ClassSession, { id: sessionId });
      if (!session) throw new NotFoundException('Class not found');
      if (session.cancelled)
        return { id: session.id, cancelled: true, notified: 0 };
      if (session.startsAt <= this.clock.now())
        throw new BadRequestException(
          'Classes that have started cannot be cancelled',
        );
      session.cancelled = true;
      await m.save(session);
      const bookings = await m.find(Booking, {
        where: { session: { id: sessionId }, status: In(ACTIVE_STATUSES) },
        relations: { user: true },
      });
      for (const b of bookings) {
        b.status = 'cancelled';
        b.cancelledAt = this.clock.now();
        await m.save(b);
        await this.notifications.notify(
          b.user.id,
          `${session.classType.name} is cancelled`,
          `Sorry, ${session.classType.name} with ${session.coach.name} has been cancelled. Your booking has been removed.`,
          m,
        );
      }
      return { id: session.id, cancelled: true, notified: bookings.length };
    });
  }
}
