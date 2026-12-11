import { Injectable } from '@nestjs/common';

/**
 * The current time, behind an injectable service so tests can move it forward
 * (e.g. to check the cancellation cutoff) without waiting.
 */
@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }
}

export const HOUR = 60 * 60 * 1000;
export const MINUTE = 60 * 1000;
