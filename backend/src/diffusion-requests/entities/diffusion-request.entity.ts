import { ApiProperty } from '@nestjs/swagger';
import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { Department } from '../../authorization/entities/department.entity';
import { DiffusionRequestStatus } from '../enums/diffusion-request-status.enum';
import { DiffusionRequestType } from '../enums/diffusion-request-type.enum';
import { DiffusionRequestAttachment } from './diffusion-request-attachment.entity';
import { DiffusionRequestUpdate } from './diffusion-request-update.entity';

export type WebsitePublicationStatus = 'not_requested' | 'pending_approval' | 'approved' | 'rejected' | 'published';

@Entity({ name: 'diffusion_requests' })
@Index('IDX_diffusion_requests_department_created', { synchronize: false })
@Index('IDX_diffusion_requests_assigned_status', ['assignedTo', 'status'])
@Index('IDX_diffusion_requests_status_created', { synchronize: false })
@Index('IDX_diffusion_requests_publication_queue', ['publishToWebsite', 'publicationStatus'], { synchronize: false })
@Check('CK_diffusion_requests_status', '"status" IN (\'submitted\', \'reviewing\', \'in_progress\', \'needs_information\', \'completed\', \'rejected\')')
@Check('CK_diffusion_requests_publication_status', '"publication_status" IN (\'not_requested\', \'pending_approval\', \'approved\', \'rejected\', \'published\')')
@Check('CK_diffusion_requests_type', '"request_type" IN (\'social_media\', \'graphic_design\', \'video\', \'photography\', \'announcement\', \'event_coverage\', \'other\')')
@Check('CK_diffusion_requests_title_not_empty', 'length(trim("title")) > 0')
@Check('CK_diffusion_requests_description_not_empty', 'length(trim("description")) > 0')
export class DiffusionRequest {
  @PrimaryColumn('uuid')
  @ApiProperty({ description: 'Id.' })
  id!: string;

  @ManyToOne(() => Department, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'department_id', foreignKeyConstraintName: 'FK_diffusion_requests_department' })
  @ApiProperty({ description: 'Department.' })
  department!: Department;

  @ManyToOne(() => User, { nullable: false, onDelete: 'RESTRICT' })
  @JoinColumn({ name: 'created_by_user_id', foreignKeyConstraintName: 'FK_diffusion_requests_created_by' })
  @ApiProperty({ description: 'Created By.' })
  createdBy!: User;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'assigned_to_user_id', foreignKeyConstraintName: 'FK_diffusion_requests_assigned_to' })
  @ApiProperty({ description: 'Assigned To.', nullable: true })
  assignedTo!: User | null;

  @Column({ type: 'varchar', length: 160 })
  @ApiProperty({ description: 'Title.' })
  title!: string;

  @Column({ type: 'text' })
  @ApiProperty({ description: 'Description.' })
  description!: string;

  @Column({ type: 'text' })
  @ApiProperty({ description: 'Objective.' })
  objective!: string;

  @Column({ name: 'contact_name', type: 'varchar', length: 120 })
  @ApiProperty({ description: 'Contact Name.' })
  contactName!: string;

  @Column({ name: 'contact_phone', type: 'varchar', length: 40 })
  @ApiProperty({ description: 'Contact Phone.' })
  contactPhone!: string;

  @Column({ name: 'contact_email', type: 'varchar', length: 320 })
  @ApiProperty({ description: 'Contact Email.' })
  contactEmail!: string;

  @Column({ name: 'event_date', type: 'date' })
  @ApiProperty({ description: 'Event Date.' })
  eventDate!: string;

  @Column({ name: 'event_time', type: 'time', nullable: true })
  @ApiProperty({ description: 'Event Time.', nullable: true })
  eventTime!: string | null;

  @Column({ type: 'varchar', length: 240 })
  @ApiProperty({ description: 'Location.' })
  location!: string;

  @Column({ name: 'target_audience', type: 'varchar', length: 500 })
  @ApiProperty({ description: 'Target Audience.' })
  targetAudience!: string;

  @Column({ name: 'open_to_public', type: 'boolean', default: false })
  @ApiProperty({ description: 'Open To Public.' })
  openToPublic!: boolean;

  @Column({ name: 'publication_text', type: 'text', nullable: true })
  @ApiProperty({ description: 'Publication Text.', nullable: true })
  publicationText!: string | null;

  @Column({ name: 'publish_to_website', type: 'boolean', default: false })
  @ApiProperty({ description: 'Indica si se solicitó publicación en la web institucional.' })
  publishToWebsite!: boolean;

  @Column({ name: 'publication_status', type: 'varchar', length: 24, default: 'not_requested' })
  @ApiProperty({ description: 'Estado independiente de la publicación web.' })
  publicationStatus!: WebsitePublicationStatus;

  @Column({ name: 'publication_approved_at', type: 'timestamptz', nullable: true })
  @ApiProperty({ description: 'Fecha de aprobación para la web.', nullable: true })
  publicationApprovedAt!: Date | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'publication_approved_by_user_id', foreignKeyConstraintName: 'FK_diffusion_requests_publication_approved_by' })
  @ApiProperty({ description: 'Usuario que aprobó la publicación.', nullable: true })
  publicationApprovedBy!: User | null;

  @Column({ name: 'published_at', type: 'timestamptz', nullable: true })
  @ApiProperty({ description: 'Fecha de publicación externa.', nullable: true })
  publishedAt!: Date | null;

  @Column({ name: 'external_publication_id', type: 'varchar', length: 160, nullable: true })
  @ApiProperty({ description: 'Identificador de publicación en la web institucional.', nullable: true })
  externalPublicationId!: string | null;

  @Column({ name: 'required_information', type: 'text', nullable: true })
  @ApiProperty({ description: 'Required Information.', nullable: true })
  requiredInformation!: string | null;

  @Column({ name: 'request_type', type: 'varchar', length: 32 })
  @ApiProperty({ description: 'Request Type.' })
  requestType!: DiffusionRequestType;

  @Column({ name: 'desired_date', type: 'date', nullable: true })
  @ApiProperty({ description: 'Desired Date.', nullable: true })
  desiredDate!: string | null;

  @Column({
    type: 'varchar',
    length: 32,
    default: DiffusionRequestStatus.SUBMITTED,
  })
  @ApiProperty({ description: 'Status.' })
  status!: DiffusionRequestStatus;

  @Column({ name: 'communications_notes', type: 'text', nullable: true })
  @ApiProperty({ description: 'Communications Notes.', nullable: true })
  communicationsNotes!: string | null;

  @OneToMany(() => DiffusionRequestAttachment, (attachment) => attachment.request)
  @ApiProperty({ description: 'Attachments.', isArray: true })
  attachments!: DiffusionRequestAttachment[];

  @OneToMany(() => DiffusionRequestUpdate, (update) => update.request)
  @ApiProperty({ description: 'Updates.', isArray: true })
  updates!: DiffusionRequestUpdate[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  @ApiProperty({ description: 'Created At.' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  @ApiProperty({ description: 'Updated At.' })
  updatedAt!: Date;
}
