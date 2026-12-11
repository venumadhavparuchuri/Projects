import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ClassSession } from '../classes/entities.js';
import { User } from '../users/user.entity.js';

export type BookingStatus =
  'confirmed' | 'waitlisted' | 'cancelled' | 'attended';

/** Statuses that hold a place (a spot or a waitlist position). */
export const ACTIVE_STATUSES: BookingStatus[] = ['confirmed', 'waitlisted'];

@Entity('bookings')
@Index(['session', 'status'])
export class Booking {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  user: User;

  @ManyToOne(() => ClassSession, { nullable: false, onDelete: 'CASCADE' })
  session: ClassSession;

  @Column({ type: 'varchar' })
  status: BookingStatus;

  @CreateDateColumn()
  createdAt: Date;

  /** When someone on the waitlist was given a spot. */
  @Column({ type: 'datetime', nullable: true })
  promotedAt: Date | null;

  @Column({ type: 'datetime', nullable: true })
  cancelledAt: Date | null;

  @Column({ type: 'datetime', nullable: true })
  checkedInAt: Date | null;
}
