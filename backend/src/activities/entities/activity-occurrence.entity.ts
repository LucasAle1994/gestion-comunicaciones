import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Activity } from './activity.entity';
import { ActivityStatus } from '../enums/activity-status.enum';

@Entity({ name: 'activity_occurrences' })
@Index('IDX_activity_occurrences_activity_start', ['activity', 'startsAt'])
@Index('IDX_activity_occurrences_status_start', ['status', 'startsAt'])
@Check('CK_activity_occurrences_date_range', '"ends_at" IS NULL OR "ends_at" > "starts_at"')
@Check('CK_activity_occurrences_status', '"status" IN (\'planned\', \'confirmed\', \'completed\', \'cancelled\')')
export class ActivityOccurrence {
  @PrimaryColumn('uuid')
  @ApiProperty({ description: 'Identificador de la jornada.' })
  id!: string;

  @ManyToOne(() => Activity, (activity) => activity.occurrences, {
    nullable: false,
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'activity_id',
    foreignKeyConstraintName: 'FK_activity_occurrences_activity',
  })
  @ApiProperty({ description: 'Actividad principal.' })
  activity!: Activity;

  @Column({ name: 'starts_at', type: 'timestamptz' })
  @ApiProperty({ description: 'Inicio de esta jornada.', format: 'date-time' })
  startsAt!: Date;

  @Column({ name: 'ends_at', type: 'timestamptz', nullable: true })
  @ApiPropertyOptional({ description: 'Finalización de esta jornada.', format: 'date-time', nullable: true })
  endsAt!: Date | null;

  @Column({ type: 'varchar', length: 24, default: ActivityStatus.PLANNED })
  @ApiProperty({ enum: ActivityStatus, description: 'Estado de esta jornada.' })
  status!: ActivityStatus;

  @Column({ type: 'text', nullable: true })
  @ApiPropertyOptional({ description: 'Observaciones específicas de la jornada.', nullable: true })
  notes!: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  @ApiProperty({ description: 'Fecha de creación.' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  @ApiProperty({ description: 'Última actualización.' })
  updatedAt!: Date;
}
