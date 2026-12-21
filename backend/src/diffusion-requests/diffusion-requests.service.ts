import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { User } from '../auth/entities/user.entity';
import { AuthorizationService } from '../authorization/authorization.service';
import { CreateDiffusionRequestDto } from './dto/create-diffusion-request.dto';
import { DiffusionRequest } from './entities/diffusion-request.entity';
import { DiffusionRequestAttachment } from './entities/diffusion-request-attachment.entity';
import { DiffusionRequestUpdate } from './entities/diffusion-request-update.entity';
import { CreateDiffusionRequestUpdateDto } from './dto/create-diffusion-request-update.dto';
import { CloudinaryStorageService } from '../storage/cloudinary-storage.service';
import type { UploadedDiffusionFile } from './uploaded-diffusion-file.type';
import { DiffusionRequestStatus } from './enums/diffusion-request-status.enum';
import { DiffusionRequestsRepository } from './diffusion-requests.repository';

@Injectable()
export class DiffusionRequestsService {
  constructor(
    private readonly repository: DiffusionRequestsRepository,
    private readonly authorization: AuthorizationService,
    private readonly storage: CloudinaryStorageService,
  ) {}

  async list(actorId: string) {
    const requests = await this.repository.list();
    const canManageAll = await this.canManageAll(actorId);
    const canReadGlobally = await this.authorization.hasPermissions(actorId, ['diffusion_requests.read']);

    const visible: DiffusionRequest[] = [];
    for (const request of requests) {
      if (canManageAll) {
        visible.push(request);
        continue;
      }

      const assignedToActor = request.assignedTo?.id === actorId;
      const createdByActor = request.createdBy.id === actorId;
      const canReadDepartment = await this.authorization.hasPermissions(
        actorId,
        ['diffusion_requests.read'],
        request.department.id,
      );
      const canCreateForDepartment = await this.authorization.hasPermissions(
        actorId,
        ['diffusion_requests.create'],
        request.department.id,
      );

      if (
        (assignedToActor && canReadGlobally) ||
        (createdByActor && (canReadGlobally || canReadDepartment)) ||
        (canReadDepartment && canCreateForDepartment)
      ) {
        visible.push(request);
      }
    }

    return Promise.all(visible.map((request) => this.toView(request, actorId, canManageAll)));
  }

  async getOne(id: string, actorId: string) {
    const request = await this.repository.findById(id);
    if (!request) throw new NotFoundException('No se encontró la solicitud.');

    const canManageAll = await this.canManageAll(actorId);
    const canReadGlobally = await this.authorization.hasPermissions(actorId, ['diffusion_requests.read']);
    const canReadDepartment = await this.authorization.hasPermissions(
      actorId,
      ['diffusion_requests.read'],
      request.department.id,
    );
    const canCreateForDepartment = await this.authorization.hasPermissions(
      actorId,
      ['diffusion_requests.create'],
      request.department.id,
    );
    const allowed =
      canManageAll ||
      (request.assignedTo?.id === actorId && canReadGlobally) ||
      (request.createdBy.id === actorId && (canReadGlobally || canReadDepartment)) ||
      (canReadDepartment && canCreateForDepartment);

    if (!allowed) throw new NotFoundException('No se encontró la solicitud.');
    return this.toView(request, actorId, canManageAll);
  }

  async listRequestableDepartments(actorId: string) {
    const departments = await this.repository.listActiveDepartments();
    const allowed = [];
    for (const department of departments) {
      if (await this.authorization.hasPermissions(actorId, ['diffusion_requests.create'], department.id)) {
        allowed.push({ id: department.id, name: department.name });
      }
    }
    return allowed;
  }

  async listAssignees(actorId: string) {
    await this.assertCanManage(actorId);
    const users = await this.repository.listAssignableUsers();
    return users.map((user) => ({ id: user.id, displayName: user.displayName, email: user.email }));
  }

  async create(dto: CreateDiffusionRequestDto, actorId: string) {
    const department = await this.repository.findActiveDepartment(dto.departmentId);
    if (!department) throw new NotFoundException('No se encontró un departamento activo.');

    await this.authorization.assertPermissions(
      actorId,
      ['diffusion_requests.create'],
      department.id,
    );

    if (dto.publishToWebsite && !dto.openToPublic) {
      throw new BadRequestException('Solo se puede solicitar publicación web para actividades abiertas al público.');
    }
    if (dto.publishToWebsite && !dto.publicationText?.trim()) {
      throw new BadRequestException('Completá el texto de publicación antes de solicitar su publicación en la web.');
    }

    const request = Object.assign(new DiffusionRequest(), {
      id: randomUUID(),
      department,
      createdBy: { id: actorId } as User,
      assignedTo: null,
      title: dto.title.trim(),
      description: dto.description.trim(),
      objective: dto.objective.trim(),
      contactName: dto.contactName.trim(),
      contactPhone: dto.contactPhone.trim(),
      contactEmail: dto.contactEmail.trim().toLowerCase(),
      eventDate: dto.eventDate,
      eventTime: dto.eventTime ?? null,
      location: dto.location.trim(),
      targetAudience: dto.targetAudience.trim(),
      openToPublic: dto.openToPublic,
      publicationText: dto.publicationText?.trim() || null,
      publishToWebsite: dto.publishToWebsite ?? false,
      publicationStatus: dto.publishToWebsite ? 'pending_approval' : 'not_requested',
      publicationApprovedAt: null,
      publicationApprovedBy: null,
      publishedAt: null,
      externalPublicationId: null,
      requiredInformation: dto.requiredInformation?.trim() || null,
      requestType: dto.requestType,
      desiredDate: dto.desiredDate ?? null,
      status: DiffusionRequestStatus.SUBMITTED,
      communicationsNotes: null,
    });

    const saved = await this.repository.save(request);
    const complete = await this.repository.findById(saved.id);
    if (!complete) throw new NotFoundException('No se pudo recuperar la solicitud creada.');
    const canManageAll = await this.canManageAll(actorId);
    return this.toView(complete, actorId, canManageAll);
  }

  async listWebsitePublicationQueue(actorId: string) {
    await this.authorization.assertPermissions(actorId, ['diffusion_requests.triage']);
    const requests = await this.repository.findWebsitePublicationQueue();
    return requests.map((request) => ({
      id: request.id,
      title: request.title,
      publicationText: request.publicationText,
      publishToWebsite: request.publishToWebsite,
      publicationStatus: request.publicationStatus,
      publicationApprovedAt: request.publicationApprovedAt,
      publishedAt: request.publishedAt,
      eventDate: request.eventDate,
      eventTime: request.eventTime,
      location: request.location,
      targetAudience: request.targetAudience,
      department: { name: request.department.name },
      attachments: (request.attachments ?? [])
        .filter((attachment) => ['image/jpeg', 'image/png', 'image/webp'].includes(attachment.mimeType))
        .map((attachment) => ({
          id: attachment.id,
          originalName: attachment.originalName,
          mimeType: attachment.mimeType,
          secureUrl: attachment.secureUrl,
        })),
    }));
  }

  async decideWebsitePublication(id: string, approved: boolean, actorId: string) {
    await this.authorization.assertPermissions(actorId, ['diffusion_requests.triage']);
    const request = await this.repository.findById(id);
    if (!request) throw new NotFoundException('No se encontró la solicitud.');
    if (!request.publishToWebsite || request.publicationStatus !== 'pending_approval') {
      throw new BadRequestException('La solicitud no está pendiente de aprobación para la web institucional.');
    }
    if (!request.openToPublic || !request.publicationText?.trim()) {
      throw new BadRequestException('La solicitud no tiene contenido público suficiente para aprobarse.');
    }

    request.publicationStatus = approved ? 'approved' : 'rejected';
    request.publicationApprovedAt = approved ? new Date() : null;
    request.publicationApprovedBy = approved ? ({ id: actorId } as User) : null;
    const decision = approved ? 'aprobada' : 'rechazada';
    const saved = await this.repository.saveRequestAndUpdate(
      request,
      Object.assign(new DiffusionRequestUpdate(), {
        id: randomUUID(),
        request,
        createdBy: { id: actorId } as User,
        type: 'publication_decision',
        message: 'Publicación para la web institucional ' + decision + '.',
        previousStatus: null,
        newStatus: null,
      }),
    );
    const complete = await this.repository.findById(saved.id);
    if (!complete) throw new NotFoundException('No se pudo recuperar la solicitud actualizada.');
    return this.toView(complete, actorId, true);
  }

  async uploadAttachments(id: string, files: UploadedDiffusionFile[], actorId: string) {
    if (files.length === 0) throw new BadRequestException('Seleccioná al menos un archivo.');
    if (files.length > 10) throw new BadRequestException('Podés adjuntar hasta 10 archivos por solicitud.');

    const request = await this.repository.findById(id);
    if (!request) throw new NotFoundException('No se encontró la solicitud.');

    const canManageAll = await this.canManageAll(actorId);
    const canCreateForDepartment = await this.authorization.hasPermissions(
      actorId,
      ['diffusion_requests.create'],
      request.department.id,
    );
    const canUpload =
      canManageAll ||
      request.createdBy.id === actorId ||
      request.assignedTo?.id === actorId ||
      canCreateForDepartment;
    if (!canUpload) throw new ForbiddenException('No tenés permiso para adjuntar archivos a esta solicitud.');

    const uploaded: Array<{
      publicId: string;
      secureUrl: string;
      resourceType: 'image' | 'raw';
      bytes: number;
      file: UploadedDiffusionFile;
    }> = [];

    try {
      for (const file of files) {
        this.assertAllowedFile(file);
        const stored = await this.storage.upload(file, request.id);
        uploaded.push({ ...stored, file });
      }

      const entities = uploaded.map(({ publicId, secureUrl, resourceType, bytes, file }) =>
        Object.assign(new DiffusionRequestAttachment(), {
          id: randomUUID(),
          request,
          provider: 'cloudinary' as const,
          publicId,
          secureUrl,
          resourceType,
          originalName: file.originalname.replace(/[\\/]/g, '_').slice(0, 255),
          mimeType: file.mimetype,
          fileSize: bytes,
        }),
      );

      const saved = await this.repository.saveAttachments(entities);
      return saved.map((attachment) => this.attachmentView(attachment));
    } catch (error) {
      await Promise.allSettled(
        uploaded.map((asset) => this.storage.delete(asset.publicId, asset.resourceType)),
      );
      throw error;
    }
  }

  private assertAllowedFile(file: UploadedDiffusionFile): void {
    const signatures: Record<string, (buffer: Buffer) => boolean> = {
      'image/jpeg': (buffer) => buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
      'image/png': (buffer) => buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      'image/webp': (buffer) => buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP',
      'application/pdf': (buffer) => buffer.length >= 5 && buffer.toString('ascii', 0, 5) === '%PDF-',
    };
    const valid = signatures[file.mimetype]?.(file.buffer);
    if (!valid) throw new BadRequestException('El contenido del archivo no coincide con su tipo permitido.');
    if (file.size > 10 * 1024 * 1024) throw new BadRequestException('Cada archivo debe pesar como máximo 10 MB.');
  }

  private attachmentView(attachment: DiffusionRequestAttachment) {
    return {
      id: attachment.id,
      originalName: attachment.originalName,
      mimeType: attachment.mimeType,
      fileSize: attachment.fileSize,
      secureUrl: attachment.secureUrl,
      createdAt: attachment.createdAt,
    };
  }

  async assign(id: string, userId: string, actorId: string) {
    await this.assertCanManage(actorId);
    await this.authorization.assertPermissions(actorId, ['diffusion_requests.assign']);
    const request = await this.repository.findById(id);
    if (!request) throw new NotFoundException('No se encontró la solicitud.');

    const assignee = await this.repository.findActiveUser(userId);
    if (!assignee) throw new NotFoundException('No se encontró un usuario activo.');
    if ([DiffusionRequestStatus.COMPLETED, DiffusionRequestStatus.REJECTED].includes(request.status)) {
      throw new BadRequestException('No se puede asignar una solicitud cerrada.');
    }

    const canWorkOnRequests = await this.authorization.hasPermissions(
      assignee.id,
      ['diffusion_requests.update_status'],
    );
    if (!canWorkOnRequests) {
      throw new BadRequestException('El usuario seleccionado no tiene permisos para trabajar solicitudes.');
    }

    request.assignedTo = assignee;
    const saved = await this.repository.saveRequestAndUpdate(
      request,
      Object.assign(new DiffusionRequestUpdate(), {
        id: randomUUID(), request, createdBy: { id: actorId } as User,
        type: 'assigned', message: 'Solicitud asignada a ' + assignee.displayName + '.',
        previousStatus: null, newStatus: null,
      }),
    );
    const complete = await this.repository.findById(saved.id);
    if (!complete) throw new NotFoundException('No se pudo recuperar la solicitud actualizada.');
    return this.toView(complete, actorId, true);
  }

  async updateStatus(id: string, status: DiffusionRequestStatus, actorId: string) {
    const request = await this.repository.findById(id);
    if (!request) throw new NotFoundException('No se encontró la solicitud.');

    await this.authorization.assertPermissions(actorId, ['diffusion_requests.update_status']);
    const canManageAll = await this.canManageAll(actorId);
    if (!canManageAll && request.assignedTo?.id !== actorId) {
      throw new ForbiddenException('Solo podés actualizar solicitudes que te fueron asignadas.');
    }

    if (!canManageAll && status === DiffusionRequestStatus.REJECTED) {
      throw new ForbiddenException('Solo Comunicaciones puede rechazar una solicitud.');
    }
    if (canManageAll && [DiffusionRequestStatus.COMPLETED, DiffusionRequestStatus.REJECTED].includes(status)) {
      await this.authorization.assertPermissions(actorId, ['diffusion_requests.close']);
    }

    this.assertTransition(request.status, status);
    const previousStatus = request.status;
    request.status = status;
    const saved = await this.repository.saveRequestAndUpdate(
      request,
      Object.assign(new DiffusionRequestUpdate(), {
        id: randomUUID(), request, createdBy: { id: actorId } as User,
        type: 'status_changed', message: 'Estado actualizado: ' + previousStatus + ' → ' + status + '.',
        previousStatus, newStatus: status,
      }),
    );
    const complete = await this.repository.findById(saved.id);
    if (!complete) throw new NotFoundException('No se pudo recuperar la solicitud actualizada.');
    return this.toView(complete, actorId, canManageAll);
  }

  async addUpdate(id: string, dto: CreateDiffusionRequestUpdateDto, actorId: string) {
    const request = await this.repository.findById(id);
    if (!request) throw new NotFoundException('No se encontró la solicitud.');
    const canManageAll = await this.canManageAll(actorId);
    const canWorkAssignedRequest = request.assignedTo?.id === actorId &&
      await this.authorization.hasPermissions(actorId, ['diffusion_requests.update_status']);
    if (!canManageAll && !canWorkAssignedRequest) {
      throw new ForbiddenException('Solo Comunicaciones o el colaborador asignado pueden agregar observaciones.');
    }
    if ([DiffusionRequestStatus.COMPLETED, DiffusionRequestStatus.REJECTED].includes(request.status)) {
      throw new BadRequestException('No se pueden agregar observaciones a una solicitud cerrada.');
    }
    const update = await this.repository.saveUpdate(Object.assign(new DiffusionRequestUpdate(), {
      id: randomUUID(), request, createdBy: { id: actorId } as User,
      type: 'note', message: dto.message.trim(), previousStatus: null, newStatus: null,
    }));
    return { id: update.id, type: update.type, message: update.message,
      previousStatus: update.previousStatus, newStatus: update.newStatus,
      createdBy: { id: actorId }, createdAt: update.createdAt };
  }

  private async canManageAll(actorId: string): Promise<boolean> {
    return this.authorization.hasPermissions(actorId, ['diffusion_requests.triage']);
  }

  private async assertCanManage(actorId: string): Promise<void> {
    await this.authorization.assertPermissions(actorId, [
      'diffusion_requests.triage',
      'diffusion_requests.assign',
    ]);
  }

  private assertTransition(current: DiffusionRequestStatus, next: DiffusionRequestStatus): void {
    if (current === next) throw new BadRequestException('La solicitud ya tiene ese estado.');

    const transitions: Record<DiffusionRequestStatus, DiffusionRequestStatus[]> = {
      [DiffusionRequestStatus.SUBMITTED]: [DiffusionRequestStatus.REVIEWING, DiffusionRequestStatus.REJECTED],
      [DiffusionRequestStatus.REVIEWING]: [
        DiffusionRequestStatus.IN_PROGRESS,
        DiffusionRequestStatus.NEEDS_INFORMATION,
        DiffusionRequestStatus.REJECTED,
      ],
      [DiffusionRequestStatus.IN_PROGRESS]: [
        DiffusionRequestStatus.NEEDS_INFORMATION,
        DiffusionRequestStatus.COMPLETED,
      ],
      [DiffusionRequestStatus.NEEDS_INFORMATION]: [
        DiffusionRequestStatus.REVIEWING,
        DiffusionRequestStatus.REJECTED,
      ],
      [DiffusionRequestStatus.COMPLETED]: [],
      [DiffusionRequestStatus.REJECTED]: [],
    };

    if (!transitions[current].includes(next)) {
      throw new BadRequestException('El cambio de estado solicitado no está permitido.');
    }
  }

  private async toView(request: DiffusionRequest, actorId: string, canManageAll: boolean) {
    const canUpdateStatus =
      (await this.authorization.hasPermissions(actorId, ['diffusion_requests.update_status'])) &&
      (canManageAll || request.assignedTo?.id === actorId);

    return {
      id: request.id,
      department: { id: request.department.id, name: request.department.name },
      title: request.title,
      description: request.description,
      objective: request.objective,
      contactName: request.contactName,
      contactPhone: request.contactPhone,
      contactEmail: request.contactEmail,
      eventDate: request.eventDate,
      eventTime: request.eventTime,
      location: request.location,
      targetAudience: request.targetAudience,
      openToPublic: request.openToPublic,
      publicationText: request.publicationText,
      publishToWebsite: request.publishToWebsite,
      publicationStatus: request.publicationStatus,
      publicationApprovedAt: request.publicationApprovedAt,
      publishedAt: request.publishedAt,
      canManagePublication: canManageAll,
      requiredInformation: request.requiredInformation,
      requestType: request.requestType,
      desiredDate: request.desiredDate,
      status: request.status,
      createdBy: { id: request.createdBy.id, displayName: request.createdBy.displayName },
      assignedTo: request.assignedTo
        ? { id: request.assignedTo.id, displayName: request.assignedTo.displayName }
        : null,
      attachments: (request.attachments ?? []).map((attachment) => this.attachmentView(attachment)),
      ...(canManageAll || request.assignedTo?.id === actorId ? { updates: (request.updates ?? []).slice()
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map((update) => ({
          id: update.id, type: update.type, message: update.message,
          previousStatus: update.previousStatus, newStatus: update.newStatus,
          createdBy: { id: update.createdBy.id, displayName: update.createdBy.displayName }, createdAt: update.createdAt,
        })) } : {}),
      canAddUpdate: canManageAll || request.assignedTo?.id === actorId,
      ...(canManageAll ? { communicationsNotes: request.communicationsNotes } : {}),
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
      canAssign: canManageAll,
      canUpdateStatus,
    };
  }
}
