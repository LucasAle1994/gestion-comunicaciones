import { ApiProperty } from '@nestjs/swagger';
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
import { User } from '../../auth/entities/user.entity';
import { CalendarEvent } from './calendar-event.entity';
import { ActivityOccurrence } from '../../activities/entities/activity-occurrence.entity';

@Entity({ name: 'calendar_event_reminders' })
@Index('IDX_calendar_event_reminders_user_scheduled', ['recipient', 'scheduledAt'])
@Index('IDX_calendar_event_reminders_event', ['event'])
@Index('IDX_calendar_event_reminders_occurrence', ['occurrence'])
@Check(
  'CK_calendar_event_reminders_source',
  '("calendar_event_id" IS NOT NULL AND "activity_occurrence_id" IS NULL) OR ("calendar_event_id" IS NULL AND "activity_occurrence_id" IS NOT NULL)',
)
@Check(
  'CK_calendar_event_reminders_status',
  '"status" IN (\'scheduled\', \'cancelled\')',
)
export class CalendarEventReminder {
  @PrimaryColumn('uuid')
  @ApiProperty({ description: 'Id.' })
  id!: string;

  @ManyToOne(() => CalendarEvent, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'calendar_event_id', foreignKeyConstraintName: 'FK_calendar_event_reminders_event' })
  @ApiProperty({ description: 'Event.' })
  event!: CalendarEvent | null;

  @ManyToOne(() => ActivityOccurrence, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'activity_occurrence_id', foreignKeyConstraintName: 'FK_calendar_event_reminders_occurrence' })
  @ApiProperty({ description: 'Activity occurrence.', nullable: true })
  occurrence!: ActivityOccurrence | null;

  @ManyToOne(() => User, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'recipient_user_id', foreignKeyConstraintName: 'FK_calendar_event_reminders_recipient' })
  @ApiProperty({ description: 'Recipient.' })
  recipient!: User;

  @Column({ name: 'scheduled_at', type: 'timestamptz' })
  @ApiProperty({ description: 'Scheduled At.' })
  scheduledAt!: Date;

  @Column({ type: 'varchar', length: 24, default: 'scheduled' })
  @ApiProperty({ description: 'Status.' })
  status!: 'scheduled' | 'cancelled';

  @Column({ name: 'cancelled_at', type: 'timestamptz', nullable: true })
  @ApiProperty({ description: 'Cancelled At.', nullable: true })
  cancelledAt!: Date | null;

  @Column({ name: 'sent_at', type: 'timestamptz', nullable: true })
  @ApiProperty({ description: 'Sent At.', nullable: true })
  sentAt!: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  @ApiProperty({ description: 'Created At.' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  @ApiProperty({ description: 'Updated At.' })
  updatedAt!: Date;
}
