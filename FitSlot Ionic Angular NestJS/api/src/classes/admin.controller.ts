import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { BookingsService } from '../bookings/bookings.service.js';
import { Roles } from '../common/auth.decorators.js';
import { CreateSessionDto } from './dto/session.dto.js';
import { SessionsService } from './sessions.service.js';

@ApiTags('admin')
@ApiBearerAuth()
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(
    private readonly sessions: SessionsService,
    private readonly bookings: BookingsService,
  ) {}

  @Post('sessions')
  @ApiOperation({ summary: 'Schedule a class' })
  create(@Body() dto: CreateSessionDto) {
    return this.sessions.create(dto);
  }

  @Delete('sessions/:id')
  @ApiOperation({ summary: 'Cancel a class and notify everyone booked' })
  cancel(@Param('id', ParseIntPipe) id: number) {
    return this.sessions.cancel(id);
  }

  @Get('sessions/:id/attendees')
  @ApiOperation({ summary: 'Members booked into a class' })
  attendees(@Param('id', ParseIntPipe) id: number) {
    return this.bookings.attendees(id);
  }

  @Post('bookings/:id/check-in')
  @HttpCode(200)
  @ApiOperation({ summary: 'Mark a member as attended' })
  checkIn(@Param('id', ParseIntPipe) id: number) {
    return this.bookings.checkIn(id);
  }
}
