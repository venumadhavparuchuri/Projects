import { Global, Module } from '@nestjs/common';
import { Clock } from './clock.js';
import { KeyedLock } from './keyed-lock.js';
import { Tx } from './tx.js';

@Global()
@Module({
  providers: [Clock, KeyedLock, Tx],
  exports: [Clock, KeyedLock, Tx],
})
export class CommonModule {}
