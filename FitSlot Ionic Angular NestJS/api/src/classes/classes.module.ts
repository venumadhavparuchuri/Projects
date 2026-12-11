import { Module } from '@nestjs/common';
import { BookingsModule } from '../bookings/bookings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AdminController } from './admin.controller.js';
import { ScheduleController } from './schedule.controller.js';
import { SessionsService } from './sessions.service.js';

@Module({
  imports: [BookingsModule, NotificationsModule],
  controllers: [ScheduleController, AdminController],
  providers: [SessionsService],
})
export class ClassesModule {}
