import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class UpdateWebsitePublicationDto {
  @ApiProperty({ description: 'Aprueba o rechaza la publicación en la web institucional.' })
  @IsBoolean()
  approved!: boolean;
}
