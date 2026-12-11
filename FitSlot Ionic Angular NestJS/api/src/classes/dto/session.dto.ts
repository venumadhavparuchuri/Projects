import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class ScheduleQueryDto {
  @ApiPropertyOptional({
    description: 'Start of the range (ISO date-time). Defaults to now.',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  from?: Date;

  @ApiPropertyOptional({
    description:
      'End of the range (ISO date-time). Defaults to 7 days after `from`.',
  })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  to?: Date;
}

export class CreateSessionDto {
  @ApiProperty({ example: 1 })
  @IsInt()
  classTypeId: number;

  @ApiProperty({ example: 1 })
  @IsInt()
  coachId: number;

  @ApiProperty({ example: '2026-12-14T18:00:00.000Z' })
  @Type(() => Date)
  @IsDate()
  startsAt: Date;

  @ApiProperty({ example: 45, minimum: 15, maximum: 180 })
  @IsInt()
  @Min(15)
  @Max(180)
  durationMinutes: number;

  @ApiProperty({ example: 12, minimum: 1, maximum: 60 })
  @IsInt()
  @Min(1)
  @Max(60)
  capacity: number;

  @ApiProperty({ example: 'Studio A' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  room: string;
}
