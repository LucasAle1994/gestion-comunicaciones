import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsArray,
  ArrayMinSize,
  ValidateNested,
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import { CreateActivityOccurrenceDto } from './create-activity-occurrence.dto';
import { ActivityVisibility } from '../enums/activity-visibility.enum';

export class CreateActivityDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  departmentId!: string;

  @ApiProperty({ example: 'Encuentro de jóvenes' })
  @IsString()
  @MinLength(4)
  @Matches(/\S/)
  @MaxLength(160)
  title!: string;

  @ApiPropertyOptional({ example: 'Actividad organizada por el departamento.' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string;

  @ApiPropertyOptional({ example: 'Encuentro' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  category?: string;

  @ApiProperty({ example: '2027-02-14T19:00:00-03:00', format: 'date-time' })
  @IsDateString()
  startAt!: string;

  @ApiPropertyOptional({ example: '2027-02-14T21:00:00-03:00', format: 'date-time' })
  @IsOptional()
  @IsDateString()
  endAt?: string;

  @ApiPropertyOptional({ type: () => [CreateActivityOccurrenceDto], description: 'Jornadas. Si se omite, se genera una jornada con startAt/endAt.' })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateActivityOccurrenceDto)
  occurrences?: CreateActivityOccurrenceDto[];

  @ApiPropertyOptional({ example: 'Salón principal' })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  location?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  responsibleUserId?: string;

  @ApiPropertyOptional({ enum: ActivityVisibility, default: ActivityVisibility.INTERNAL })
  @IsOptional()
  @IsEnum(ActivityVisibility)
  visibility?: ActivityVisibility;

  @ApiPropertyOptional({ example: 'Coordinar apertura del salón.' })
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  internalNotes?: string;
}
