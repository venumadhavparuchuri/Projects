import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, EntityManager } from 'typeorm';
import { KeyedLock } from './keyed-lock.js';

/**
 * Runs a write transaction, one at a time.
 *
 * SQLite allows a single writer, and TypeORM shares one connection for it, so two
 * overlapping transactions would collide. Queueing them also makes "check capacity,
 * then insert" atomic, which is what prevents overbooking. Always lock first, then
 * open the transaction, so nothing can wait on the two in opposite orders.
 *
 * With Postgres or MySQL this would become a per-class lock
 * (SELECT ... FROM sessions WHERE id = $1 FOR UPDATE) so unrelated bookings run in parallel.
 */
@Injectable()
export class Tx {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly lock: KeyedLock,
  ) {}

  run<T>(work: (m: EntityManager) => Promise<T>): Promise<T> {
    return this.lock.run('write', () => this.db.transaction(work));
  }
}
