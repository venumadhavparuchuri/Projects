import { Injectable } from '@nestjs/common';

/**
 * Runs async work one at a time per key (e.g. per class session).
 *
 * Booking a spot is "count confirmed bookings, then insert". If two requests for the
 * last spot interleave between those steps, the class is overbooked. Serialising work
 * per session prevents that without blocking bookings for other classes.
 *
 * This works for a single API instance. With several instances, the same guarantee
 * comes from the database instead (e.g. SELECT ... FOR UPDATE on the session row).
 */
@Injectable()
export class KeyedLock {
  private readonly tails = new Map<string, Promise<unknown>>();

  async run<T>(key: string, work: () => Promise<T>): Promise<T> {
    const previous = this.tails.get(key) ?? Promise.resolve();
    const current = previous.catch(() => undefined).then(work);
    const tail = current.catch(() => undefined);
    this.tails.set(key, tail);
    try {
      return await current;
    } finally {
      if (this.tails.get(key) === tail) this.tails.delete(key);
    }
  }
}
