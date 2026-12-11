import {
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { type AuthUser, CurrentUser } from '../common/auth.decorators.js';
import { BookingsService } from './bookings.service.js';

@ApiTags('bookings')
@ApiBearerAuth()
@Controller()
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post('sessions/:id/book')
  @ApiOperation({
    summary: 'Book a spot, or join the waitlist if the class is full',
  })
  book(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) sessionId: number,
  ) {
    return this.bookings.book(user.id, sessionId);
  }

  @Delete('bookings/:id')
  @ApiOperation({
    summary:
      'Cancel a booking (up to 1 hour before the class) or leave the waitlist',
  })
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.bookings.cancel(user.id, id);
  }

  @Get('me/bookings')
  @ApiOperation({ summary: 'Your upcoming bookings and recent history' })
  mine(@CurrentUser() user: AuthUser) {
    return this.bookings.mine(user.id);
  }

  @Get('me/stats')
  @ApiOperation({ summary: 'Your activity stats' })
  stats(@CurrentUser() user: AuthUser) {
    return this.bookings.stats(user.id);
  }
}
