import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { User } from '../auth/entities/user.entity';
import { Department } from '../authorization/entities/department.entity';
import { UserRoleAssignment } from '../authorization/entities/user-role-assignment.entity';
import { DiffusionRequest } from './entities/diffusion-request.entity';
import { DiffusionRequestAttachment } from './entities/diffusion-request-attachment.entity';
import { DiffusionRequestUpdate } from './entities/diffusion-request-update.entity';

@Injectable()
export class DiffusionRequestsRepository {
  constructor(
    @InjectRepository(DiffusionRequest)
    private readonly requests: Repository<DiffusionRequest>,
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(UserRoleAssignment)
    private readonly assignments: Repository<UserRoleAssignment>,
    @InjectRepository(DiffusionRequestAttachment)
    private readonly attachments: Repository<DiffusionRequestAttachment>,
    @InjectRepository(DiffusionRequestUpdate)
    private readonly updates: Repository<DiffusionRequestUpdate>,
    private readonly dataSource: DataSource,
  ) {}

  list(): Promise<DiffusionRequest[]> {
    return this.requests.find({
      relations: { department: true, createdBy: true, assignedTo: true, attachments: true, updates: { createdBy: true } },
      order: { createdAt: 'DESC' },
    });
  }

  findById(id: string): Promise<DiffusionRequest | null> {
    return this.requests.findOne({
      where: { id },
      relations: { department: true, createdBy: true, assignedTo: true, attachments: true, updates: { createdBy: true } },
    });
  }

  findWebsitePublicationQueue(): Promise<DiffusionRequest[]> {
    return this.requests.find({
      where: { publishToWebsite: true, publicationStatus: 'approved' },
      relations: { department: true, attachments: true },
      order: { publicationApprovedAt: 'ASC' },
    });
  }

  findActiveDepartment(id: string): Promise<Department | null> {
    return this.departments.findOne({ where: { id, isActive: true } });
  }

  listActiveDepartments(): Promise<Department[]> {
    return this.departments.find({ where: { isActive: true }, order: { name: 'ASC' } });
  }

  findActiveUser(id: string): Promise<User | null> {
    return this.users.findOne({ where: { id, isActive: true } });
  }

  async listAssignableUsers(): Promise<User[]> {
    const assignments = await this.assignments
      .createQueryBuilder('assignment')
      .innerJoinAndSelect('assignment.user', 'user')
      .innerJoin('assignment.role', 'role')
      .innerJoin('role.permissions', 'permission')
      .where('permission.code = :permission', { permission: 'diffusion_requests.update_status' })
      .andWhere('user.is_active = true')
      .andWhere('assignment.revoked_at IS NULL')
      .andWhere('(assignment.expires_at IS NULL OR assignment.expires_at > :now)', { now: new Date() })
      .andWhere('assignment.department_id IS NULL')
      .orderBy('user.displayName', 'ASC')
      .getMany();

    return [...new Map(assignments.map((assignment) => [assignment.user.id, assignment.user])).values()];
  }

  saveAttachments(items: DiffusionRequestAttachment[]): Promise<DiffusionRequestAttachment[]> {
    return this.attachments.save(items);
  }

  saveUpdate(update: DiffusionRequestUpdate): Promise<DiffusionRequestUpdate> {
    return this.updates.save(update);
  }

  save(request: DiffusionRequest): Promise<DiffusionRequest> {
    return this.requests.save(request);
  }

  saveRequestAndUpdate(
    request: DiffusionRequest,
    update: DiffusionRequestUpdate,
  ): Promise<DiffusionRequest> {
    return this.dataSource.transaction(async (manager) => {
      const savedRequest = await manager.getRepository(DiffusionRequest).save(request);
      await manager.getRepository(DiffusionRequestUpdate).save({
        ...update,
        request: savedRequest,
      });
      return savedRequest;
    });
  }
}
