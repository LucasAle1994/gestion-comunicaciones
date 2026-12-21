import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { DiffusionRequestType } from '../enums/diffusion-request-type.enum';

export class CreateDiffusionRequestDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  departmentId!: string;

  @ApiProperty({ example: 'Encuentro de jóvenes' })
  @IsString()
  @MinLength(4)
  @MaxLength(160)
  title!: string;

  @ApiProperty({ example: 'Descripción de la actividad y qué se realizará.' })
  @IsString()
  @MinLength(10)
  @MaxLength(5000)
  description!: string;

  @ApiProperty({ example: 'Acercar a los jóvenes de la comunidad.' })
  @IsString()
  @MinLength(5)
  @MaxLength(2000)
  objective!: string;

  @ApiProperty({ example: 'María Pérez' })
  @IsString()
  @MinLength(3)
  @MaxLength(120)
  contactName!: string;

  @ApiProperty({ example: '+54 381 555 1234' })
  @IsString()
  @MinLength(6)
  @MaxLength(40)
  contactPhone!: string;

  @ApiProperty({ example: 'responsable@example.com' })
  @IsEmail()
  @MaxLength(320)
  contactEmail!: string;

  @ApiProperty({ format: 'date', example: '2027-01-20' })
  @IsDateString({ strict: true })
  eventDate!: string;

  @ApiPropertyOptional({ example: '18:30' })
  @IsOptional()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  eventTime?: string;

  @ApiProperty({ example: 'Iglesia Tucumán Centro' })
  @IsString()
  @MinLength(2)
  @MaxLength(240)
  location!: string;

  @ApiProperty({ example: 'Jóvenes y adolescentes de la comunidad' })
  @IsString()
  @MinLength(2)
  @MaxLength(500)
  targetAudience!: string;

  @ApiProperty({ description: 'Indica si la actividad está abierta a personas ajenas a la iglesia.' })
  @IsBoolean()
  openToPublic!: boolean;

  @ApiPropertyOptional({ description: 'Solicita que el contenido sea evaluado para la web institucional.', default: false })
  @IsOptional()
  @IsBoolean()
  publishToWebsite?: boolean;

  @ApiPropertyOptional({ example: 'Te invitamos a participar...' })
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  publicationText?: string;

  @ApiPropertyOptional({ example: 'Debe figurar el teléfono de contacto.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  requiredInformation?: string;

  @ApiProperty({ enum: DiffusionRequestType })
  @IsEnum(DiffusionRequestType)
  requestType!: DiffusionRequestType;

  @ApiPropertyOptional({ format: 'date', example: '2027-01-15' })
  @IsOptional()
  @IsDateString({ strict: true })
  desiredDate?: string;
}
