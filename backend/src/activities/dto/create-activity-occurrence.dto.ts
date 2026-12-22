import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ActivityStatus } from '../enums/activity-status.enum';

export class CreateActivityOccurrenceDto {
  @ApiProperty({ example: '2027-02-14T19:00:00-03:00', format: 'date-time' })
  @IsDateString()
  startsAt!: string;

  @ApiPropertyOptional({ example: '2027-02-14T21:00:00-03:00', format: 'date-time' })
  @IsOptional()
  @IsDateString()
  endsAt?: string;

  @ApiPropertyOptional({ enum: ActivityStatus, default: ActivityStatus.PLANNED })
  @IsOptional()
  @IsEnum(ActivityStatus)
  status?: ActivityStatus;

  @ApiPropertyOptional({ example: 'Jornada especial del sábado.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
