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
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { DiffusionRequest } from './diffusion-request.entity';
import { DiffusionRequestStatus } from '../enums/diffusion-request-status.enum';

export type DiffusionRequestUpdateType = 'note' | 'status_changed' | 'assigned' | 'publication_decision';

@Entity({ name: 'diffusion_request_updates' })
@Index('IDX_diffusion_request_updates_request_created', ['request', 'createdAt'])
@Check('CK_diffusion_request_updates_type', '"type" IN (\'note\', \'status_changed\', \'assigned\', \'publication_decision\')')
export class DiffusionRequestUpdate {
  @PrimaryColumn('uuid')
  @ApiProperty({ description: 'Id.' })
  id!: string;

  @ManyToOne(() => DiffusionRequest, (request) => request.updates, { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'diffusion_request_id', foreignKeyConstraintName: 'FK_diffusion_request_updates_request' })
  @ApiProperty({ description: 'Request.' })
  request!: DiffusionRequest;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_user_id', foreignKeyConstraintName: 'FK_diffusion_request_updates_created_by' })
  @ApiProperty({ description: 'Created By.' })
  createdBy!: User;

  @Column({ type: 'varchar', length: 24 })
  @ApiProperty({ description: 'Type.' })
  type!: DiffusionRequestUpdateType;

  @Column({ type: 'text' })
  @ApiProperty({ description: 'Message.' })
  message!: string;

  @Column({ name: 'previous_status', type: 'varchar', length: 32, nullable: true })
  @ApiProperty({ description: 'Previous Status.', nullable: true })
  previousStatus!: DiffusionRequestStatus | null;

  @Column({ name: 'new_status', type: 'varchar', length: 32, nullable: true })
  @ApiProperty({ description: 'New Status.', nullable: true })
  newStatus!: DiffusionRequestStatus | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  @ApiProperty({ description: 'Created At.' })
  createdAt!: Date;
}
