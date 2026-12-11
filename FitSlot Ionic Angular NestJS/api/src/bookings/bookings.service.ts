import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager, In, LessThan } from 'typeorm';
import { ClassSession } from '../classes/entities.js';
import { Clock, HOUR, MINUTE } from '../common/clock.js';
import { Tx } from '../common/tx.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { ACTIVE_STATUSES, Booking } from './booking.entity.js';

/** Bookings can be cancelled until this long before the class starts. */
export const CANCELLATION_CUTOFF_MS = 1 * HOUR;
/** How far ahead members can book. */
export const BOOKING_HORIZON_MS = 14 * 24 * HOUR;
/** Maximum waitlist length per class. */
export const MAX_WAITLIST = 10;

const endOf = (s: ClassSession) =>
  new Date(s.startsAt.getTime() + s.durationMinutes * MINUTE);

@Injectable()
export class BookingsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly tx: Tx,
    private readonly clock: Clock,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Books a spot, or a place on the waitlist when the class is full.
   * Runs as a queued write transaction (see Tx), so the capacity check and the insert
   * can't interleave with another booking.
   */
  book(userId: number, sessionId: number) {
    return this.tx.run(async (m) => {
      const session = await m.findOne(ClassSession, {
        where: { id: sessionId },
      });
      if (!session) throw new NotFoundException('Class not found');
      const now = this.clock.now();
      if (session.cancelled)
        throw new BadRequestException('This class has been cancelled');
      if (session.startsAt <= now)
        throw new BadRequestException('This class has already started');
      if (session.startsAt.getTime() - now.getTime() > BOOKING_HORIZON_MS) {
        throw new BadRequestException(
          'Classes open for booking 14 days in advance',
        );
      }

      const existing = await m.findOne(Booking, {
        where: {
          user: { id: userId },
          session: { id: sessionId },
          status: In(ACTIVE_STATUSES),
        },
      });
      if (existing) {
        throw new ConflictException(
          existing.status === 'confirmed'
            ? "You're already booked into this class"
            : "You're already on the waitlist",
        );
      }

      await this.assertNoClash(m, userId, session);

      const confirmed = await m.count(Booking, {
        where: { session: { id: sessionId }, status: 'confirmed' },
      });
      let status: Booking['status'] = 'confirmed';
      if (confirmed >= session.capacity) {
        const waiting = await m.count(Booking, {
          where: { session: { id: sessionId }, status: 'waitlisted' },
        });
        if (waiting >= MAX_WAITLIST)
          throw new ConflictException('This class and its waitlist are full');
        status = 'waitlisted';
      }

      const booking = await m.save(
        m.create(Booking, {
          user: { id: userId },
          session: { id: sessionId },
          status,
        }),
      );
      return this.view(m, booking.id);
    });
  }

  /** Cancels a booking. If it held a spot, the first person on the waitlist gets it. */
  cancel(userId: number, bookingId: number) {
    return this.tx.run(async (m) => {
      const booking = await m.findOne(Booking, {
        where: { id: bookingId },
        relations: { user: true, session: true },
      });
      if (!booking || booking.user.id !== userId)
        throw new NotFoundException('Booking not found');
      if (!ACTIVE_STATUSES.includes(booking.status))
        throw new BadRequestException('This booking is no longer active');
      const now = this.clock.now();
      // Leaving a waitlist is always allowed; giving up a spot isn't, close to the start.
      if (
        booking.status === 'confirmed' &&
        booking.session.startsAt.getTime() - now.getTime() <
          CANCELLATION_CUTOFF_MS
      ) {
        throw new BadRequestException(
          'Bookings can only be cancelled up to 1 hour before the class starts',
        );
      }
      const heldSpot = booking.status === 'confirmed';
      booking.status = 'cancelled';
      booking.cancelledAt = now;
      await m.save(booking);
      if (heldSpot) await this.promoteFromWaitlist(m, booking.session);
      return this.view(m, booking.id);
    });
  }

  /** Gives free spots to the earliest waitlisted members and notifies them. */
  async promoteFromWaitlist(m: EntityManager, session: ClassSession) {
    if (session.startsAt <= this.clock.now()) return;
    const confirmed = await m.count(Booking, {
      where: { session: { id: session.id }, status: 'confirmed' },
    });
    const free = session.capacity - confirmed;
    if (free <= 0) return;
    const next = await m.find(Booking, {
      where: { session: { id: session.id }, status: 'waitlisted' },
      order: { id: 'ASC' }, // first come, first served
      take: free,
      relations: { user: true },
    });
    const full = await m.findOneOrFail(ClassSession, {
      where: { id: session.id },
    });
    for (const b of next) {
      b.status = 'confirmed';
      b.promotedAt = this.clock.now();
      await m.save(b);
      await this.notifications.notify(
        b.user.id,
        "You're in! 🎉",
        `A spot opened up in ${full.classType.name}, so you've been moved off the waitlist. Your spot is confirmed.`,
        m,
      );
    }
  }

  /** The member's bookings: upcoming (with waitlist position) and recent history. */
  async mine(userId: number) {
    const bookings = await this.db.getRepository(Booking).find({
      where: { user: { id: userId } },
      relations: { session: true },
      order: { session: { startsAt: 'ASC' } },
    });
    const now = this.clock.now();
    const upcoming = [];
    const past = [];
    for (const b of bookings) {
      const isFuture = endOf(b.session) > now;
      if (isFuture && ACTIVE_STATUSES.includes(b.status))
        upcoming.push(await this.view(this.db.manager, b.id));
      else if (!isFuture && b.status !== 'cancelled')
        past.push(await this.view(this.db.manager, b.id));
    }
    return { upcoming, past: past.reverse().slice(0, 20) };
  }

  /** Simple activity stats for the profile screen. */
  async stats(userId: number) {
    const rows = await this.db
      .getRepository(Booking)
      .find({ where: { user: { id: userId } }, relations: { session: true } });
    const now = this.clock.now();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const attended = rows.filter((b) => b.status === 'attended');
    const favourite = new Map<string, number>();
    for (const b of attended)
      favourite.set(
        b.session.classType.name,
        (favourite.get(b.session.classType.name) ?? 0) + 1,
      );
    const top = [...favourite.entries()].sort((a, b) => b[1] - a[1])[0];
    return {
      attendedTotal: attended.length,
      attendedThisMonth: attended.filter(
        (b) => b.session.startsAt >= monthStart,
      ).length,
      upcoming: rows.filter(
        (b) => b.status === 'confirmed' && b.session.startsAt > now,
      ).length,
      waitlisted: rows.filter(
        (b) => b.status === 'waitlisted' && b.session.startsAt > now,
      ).length,
      favouriteClass: top ? top[0] : null,
    };
  }

  /** A booking with its session and, for waitlisted bookings, the position in the queue. */
  async view(m: EntityManager, bookingId: number) {
    const b = await m.findOneOrFail(Booking, {
      where: { id: bookingId },
      relations: { session: true },
    });
    let waitlistPosition: number | null = null;
    if (b.status === 'waitlisted') {
      // IDs increase in booking order, so "ahead of me" is simply a lower ID.
      const ahead = await m.count(Booking, {
        where: {
          session: { id: b.session.id },
          status: 'waitlisted',
          id: LessThan(b.id),
        },
      });
      waitlistPosition = ahead + 1;
    }
    return {
      id: b.id,
      status: b.status,
      waitlistPosition,
      promotedAt: b.promotedAt,
      createdAt: b.createdAt,
      canCancel: this.canCancel(b),
      session: {
        id: b.session.id,
        name: b.session.classType.name,
        color: b.session.classType.color,
        coach: b.session.coach.name,
        startsAt: b.session.startsAt,
        durationMinutes: b.session.durationMinutes,
        room: b.session.room,
        cancelled: b.session.cancelled,
      },
    };
  }

  private canCancel(b: Booking): boolean {
    if (b.status === 'waitlisted') return b.session.startsAt > this.clock.now();
    if (b.status !== 'confirmed') return false;
    return (
      b.session.startsAt.getTime() - this.clock.now().getTime() >=
      CANCELLATION_CUTOFF_MS
    );
  }

  /** Members can't hold confirmed spots in two classes that overlap in time. */
  private async assertNoClash(
    m: EntityManager,
    userId: number,
    session: ClassSession,
  ) {
    const others = await m.find(Booking, {
      where: { user: { id: userId }, status: 'confirmed' },
      relations: { session: true },
    });
    const clash = others.find(
      (b) =>
        !b.session.cancelled &&
        b.session.startsAt < endOf(session) &&
        endOf(b.session) > session.startsAt,
    );
    if (clash) {
      throw new ConflictException(
        `This overlaps with ${clash.session.classType.name}, which you're already booked into`,
      );
    }
  }

  /** For staff: everyone booked into a class. */
  async attendees(sessionId: number) {
    const session = await this.db
      .getRepository(ClassSession)
      .findOneBy({ id: sessionId });
    if (!session) throw new NotFoundException('Class not found');
    const bookings = await this.db.getRepository(Booking).find({
      where: {
        session: { id: sessionId },
        status: In(['confirmed', 'attended', 'waitlisted']),
      },
      relations: { user: true },
      order: { id: 'ASC' },
    });
    return bookings.map((b) => ({
      bookingId: b.id,
      status: b.status,
      name: b.user.name,
      email: b.user.email,
      checkedInAt: b.checkedInAt,
    }));
  }

  /** For staff: mark a confirmed member as attended. Allowed from 30 minutes before the start. */
  checkIn(bookingId: number) {
    return this.tx.run(async (m) => {
      const b = await m.findOne(Booking, {
        where: { id: bookingId },
        relations: { session: true },
      });
      if (!b) throw new NotFoundException('Booking not found');
      if (b.status !== 'attended') {
        if (b.status !== 'confirmed')
          throw new BadRequestException(
            'Only confirmed bookings can be checked in',
          );
        if (
          b.session.startsAt.getTime() - this.clock.now().getTime() >
          30 * MINUTE
        ) {
          throw new ForbiddenException(
            'Check-in opens 30 minutes before the class',
          );
        }
        b.status = 'attended';
        b.checkedInAt = this.clock.now();
        await m.save(b);
      }
      return this.view(m, b.id);
    });
  }
}
