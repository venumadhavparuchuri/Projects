import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/auth.decorators.js';
import { ScheduleQueryDto } from './dto/session.dto.js';
import { SessionsService } from './sessions.service.js';

@ApiTags('schedule')
@ApiBearerAuth()
@Controller()
export class ScheduleController {
  constructor(private readonly sessions: SessionsService) {}

  @Get('sessions')
  @ApiOperation({
    summary: 'Timetable with spots left and your booking status',
  })
  schedule(@CurrentUser() user: AuthUser, @Query() q: ScheduleQueryDto) {
    return this.sessions.schedule(user.id, q.from, q.to);
  }

  @Get('class-types')
  @ApiOperation({ summary: 'Kinds of classes' })
  classTypes() {
    return this.sessions.classTypes();
  }

  @Get('coaches')
  @ApiOperation({ summary: 'Coaches' })
  coaches() {
    return this.sessions.coaches();
  }
}
