import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { User } from '../auth/entities/user.entity';
import { AuthorizationService } from '../authorization/authorization.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { UpdateActivityOccurrenceDto } from './dto/update-activity-occurrence.dto';
import { CreateActivityOccurrenceDto } from './dto/create-activity-occurrence.dto';
import { Activity } from './entities/activity.entity';
import { ActivityOccurrence } from './entities/activity-occurrence.entity';
import { ActivityStatus } from './enums/activity-status.enum';
import { ActivityVisibility } from './enums/activity-visibility.enum';
import { ActivitiesRepository } from './repositories/activities.repository';

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly repository: ActivitiesRepository,
    private readonly authorization: AuthorizationService,
  ) {}

  async list(actorId: string) {
    const activities = await this.repository.list();
    const canReadGlobally = await this.authorization.hasPermissions(actorId, ['activities.read']);
    const visible: Activity[] = [];

    for (const activity of activities) {
      if (
        canReadGlobally ||
        (await this.authorization.hasPermissions(
          actorId,
          ['activities.read'],
          activity.department.id,
        ))
      ) {
        visible.push(activity);
      }
    }

    return Promise.all(visible.map((activity) => this.toView(activity, actorId)));
  }

  async listCreatableDepartments(actorId: string) {
    const departments = await this.repository.listActiveDepartments();
    const allowed: { id: string; name: string }[] = [];

    for (const department of departments) {
      if (
        await this.authorization.hasPermissions(
          actorId,
          ['activities.create'],
          department.id,
        )
      ) {
        allowed.push({ id: department.id, name: department.name });
      }
    }

    return allowed;
  }

  async getOne(id: string, actorId: string) {
    const activity = await this.repository.findById(id);
    if (!activity) throw new NotFoundException('No se encontró la actividad.');

    const allowed =
      (await this.authorization.hasPermissions(actorId, ['activities.read'])) ||
      (await this.authorization.hasPermissions(
        actorId,
        ['activities.read'],
        activity.department.id,
      ));

    if (!allowed) throw new NotFoundException('No se encontró la actividad.');
    return this.toView(activity, actorId);
  }

  async create(dto: CreateActivityDto, actorId: string) {
    const department = await this.repository.findActiveDepartment(dto.departmentId);
    if (!department) throw new NotFoundException('No se encontró un departamento activo.');

    await this.authorization.assertPermissions(
      actorId,
      ['activities.create'],
      department.id,
    );

    const occurrenceInputs = dto.occurrences?.length
      ? dto.occurrences
      : [{ startsAt: dto.startAt, endsAt: dto.endAt, status: ActivityStatus.PLANNED, notes: undefined }];
    const occurrences = occurrenceInputs.map((item) => {
      const startsAt = new Date(item.startsAt);
      const endsAt = item.endsAt ? new Date(item.endsAt) : null;
      this.assertDateRange(startsAt, endsAt);
      return { startsAt, endsAt, status: item.status ?? ActivityStatus.PLANNED, notes: item.notes?.trim() || null };
    });
    const uniqueStarts = new Set(occurrences.map((item) => item.startsAt.getTime()));
    if (uniqueStarts.size !== occurrences.length) {
      throw new BadRequestException('No puede haber dos jornadas con el mismo horario de inicio.');
    }
    occurrences.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
    const startAt = occurrences[0].startsAt;
    const endAt = occurrences[0].endsAt;
    const responsible = dto.responsibleUserId
      ? await this.repository.findActiveUser(dto.responsibleUserId)
      : null;
    if (dto.responsibleUserId && !responsible) {
      throw new NotFoundException('No se encontró un responsable activo.');
    }

    const activity = Object.assign(new Activity(), {
      id: randomUUID(),
      department,
      createdBy: { id: actorId } as User,
      responsible,
      title: dto.title.trim(),
      description: dto.description?.trim() || null,
      category: dto.category?.trim() || null,
      startAt,
      endAt,
      location: dto.location?.trim() || null,
      visibility: dto.visibility ?? ActivityVisibility.INTERNAL,
      status: ActivityStatus.PLANNED,
      internalNotes: dto.internalNotes?.trim() || null,
      archivedAt: null,
    });

    const saved = await this.repository.saveWithOccurrences(activity, occurrences);
    const complete = await this.repository.findById(saved.id);
    if (!complete) throw new NotFoundException('No se pudo recuperar la actividad creada.');
    return this.toView(complete, actorId);
  }

  async update(id: string, dto: UpdateActivityDto, actorId: string) {
    const activity = await this.repository.findById(id);
    if (!activity) throw new NotFoundException('No se encontró la actividad.');

    await this.authorization.assertPermissions(
      actorId,
      ['activities.update'],
      activity.department.id,
    );

    const nextStart = dto.startAt ? new Date(dto.startAt) : activity.startAt;
    const nextEnd =
      dto.endAt !== undefined
        ? (dto.endAt ? new Date(dto.endAt) : null)
        : activity.endAt;
    this.assertDateRange(nextStart, nextEnd);

    if (dto.responsibleUserId !== undefined) {
      const responsible = dto.responsibleUserId
        ? await this.repository.findActiveUser(dto.responsibleUserId)
        : null;
      if (dto.responsibleUserId && !responsible) {
        throw new NotFoundException('No se encontró un responsable activo.');
      }
      activity.responsible = responsible;
    }

    if (dto.title !== undefined) activity.title = dto.title.trim();
    if (dto.description !== undefined) activity.description = dto.description.trim() || null;
    if (dto.category !== undefined) activity.category = dto.category.trim() || null;
    if (dto.startAt !== undefined) activity.startAt = nextStart;
    if (dto.endAt !== undefined) activity.endAt = nextEnd;
    if (dto.location !== undefined) activity.location = dto.location.trim() || null;
    if (dto.visibility !== undefined) activity.visibility = dto.visibility;
    if (dto.internalNotes !== undefined) activity.internalNotes = dto.internalNotes.trim() || null;
    if (dto.status !== undefined && dto.status !== activity.status) {
      this.assertStatusTransition(activity.status, dto.status);
      activity.status = dto.status;
    }

    const saved = await this.repository.save(activity);
    if ((dto.startAt !== undefined || dto.endAt !== undefined) && activity.occurrences?.length) {
      const firstOccurrence = [...activity.occurrences].sort(
        (a, b) => a.startsAt.getTime() - b.startsAt.getTime(),
      )[0];
      firstOccurrence.startsAt = activity.startAt;
      firstOccurrence.endsAt = activity.endAt;
      await this.repository.saveOccurrence(firstOccurrence);
    }
    const complete = await this.repository.findById(saved.id);
    if (!complete) throw new NotFoundException('No se pudo recuperar la actividad actualizada.');
    return this.toView(complete, actorId);
  }

  async addOccurrence(
    activityId: string,
    dto: CreateActivityOccurrenceDto,
    actorId: string,
  ) {
    const activity = await this.repository.findById(activityId);
    if (!activity) throw new NotFoundException('No se encontró la actividad.');
    await this.authorization.assertPermissions(
      actorId,
      ['activities.update'],
      activity.department.id,
    );
    const startsAt = new Date(dto.startsAt);
    const endsAt = dto.endsAt ? new Date(dto.endsAt) : null;
    this.assertDateRange(startsAt, endsAt);
    if (activity.occurrences.some((item) => item.startsAt.getTime() === startsAt.getTime())) {
      throw new BadRequestException('Ya existe una jornada con ese horario de inicio.');
    }
    const occurrence = Object.assign(new ActivityOccurrence(), {
      id: randomUUID(),
      activity,
      startsAt,
      endsAt,
      status: dto.status ?? ActivityStatus.PLANNED,
      notes: dto.notes?.trim() || null,
    });
    const saved = await this.repository.saveOccurrence(occurrence);
    return { id: saved.id, activityId, startsAt: saved.startsAt, endsAt: saved.endsAt, status: saved.status, notes: saved.notes };
  }

  async updateOccurrence(
    activityId: string,
    occurrenceId: string,
    dto: UpdateActivityOccurrenceDto,
    actorId: string,
  ) {
    const occurrence = await this.repository.findOccurrence(activityId, occurrenceId);
    if (!occurrence) throw new NotFoundException('No se encontró la jornada de la actividad.');
    await this.authorization.assertPermissions(
      actorId,
      ['activities.update'],
      occurrence.activity.department.id,
    );

    const startsAt = dto.startsAt !== undefined ? new Date(dto.startsAt) : occurrence.startsAt;
    const endsAt = dto.endsAt !== undefined
      ? (dto.endsAt ? new Date(dto.endsAt) : null)
      : occurrence.endsAt;
    this.assertDateRange(startsAt, endsAt);
    if (dto.startsAt !== undefined) {
      const duplicate = await this.repository.findOccurrenceAt(activityId, startsAt, occurrenceId);
      if (duplicate) {
        throw new BadRequestException('Ya existe otra jornada con ese horario de inicio.');
      }
      occurrence.startsAt = startsAt;
    }
    if (dto.endsAt !== undefined) occurrence.endsAt = endsAt;
    if (dto.status !== undefined && dto.status !== occurrence.status) {
      this.assertStatusTransition(occurrence.status, dto.status);
      occurrence.status = dto.status;
    }
    if (dto.notes !== undefined) occurrence.notes = dto.notes?.trim() || null;

    const saved = await this.repository.saveOccurrence(occurrence);
    return {
      id: saved.id,
      activityId,
      startsAt: saved.startsAt,
      endsAt: saved.endsAt,
      status: saved.status,
      notes: saved.notes,
    };
  }

  async archive(id: string, actorId: string) {
    const activity = await this.repository.findById(id);
    if (!activity) throw new NotFoundException('No se encontró la actividad.');

    await this.authorization.assertPermissions(
      actorId,
      ['activities.delete'],
      activity.department.id,
    );

    activity.archivedAt = new Date();
    await this.repository.save(activity);
    return { id: activity.id, archived: true };
  }

  private parseAndValidateDates(startAt: string, endAt?: string) {
    const start = new Date(startAt);
    const end = endAt ? new Date(endAt) : null;
    this.assertDateRange(start, end);
    return { startAt: start, endAt: end };
  }

  private assertDateRange(startAt: Date, endAt: Date | null): void {
    if (Number.isNaN(startAt.getTime()) || (endAt && Number.isNaN(endAt.getTime()))) {
      throw new BadRequestException('Las fechas de la actividad no son válidas.');
    }
    if (endAt && endAt <= startAt) {
      throw new BadRequestException('La fecha de finalización debe ser posterior al inicio.');
    }
  }

  private assertStatusTransition(current: ActivityStatus, next: ActivityStatus): void {
    const transitions: Record<ActivityStatus, ActivityStatus[]> = {
      [ActivityStatus.PLANNED]: [ActivityStatus.CONFIRMED, ActivityStatus.CANCELLED],
      [ActivityStatus.CONFIRMED]: [ActivityStatus.COMPLETED, ActivityStatus.CANCELLED],
      [ActivityStatus.COMPLETED]: [],
      [ActivityStatus.CANCELLED]: [],
    };

    if (!transitions[current].includes(next)) {
      throw new BadRequestException('El cambio de estado solicitado no está permitido.');
    }
  }

  private async toView(activity: Activity, actorId: string) {
    const [canUpdate, canArchive] = await Promise.all([
      this.authorization.hasPermissions(
        actorId,
        ['activities.update'],
        activity.department.id,
      ),
      this.authorization.hasPermissions(
        actorId,
        ['activities.delete'],
        activity.department.id,
      ),
    ]);

    return {
      id: activity.id,
      department: { id: activity.department.id, name: activity.department.name },
      createdBy: { id: activity.createdBy.id, displayName: activity.createdBy.displayName },
      responsible: activity.responsible
        ? { id: activity.responsible.id, displayName: activity.responsible.displayName }
        : null,
      title: activity.title,
      description: activity.description,
      category: activity.category,
      startAt: activity.startAt,
      endAt: activity.endAt,
      occurrences: (activity.occurrences ?? []).map((occurrence) => ({
        id: occurrence.id,
        startsAt: occurrence.startsAt,
        endsAt: occurrence.endsAt,
        status: occurrence.status,
        notes: occurrence.notes,
      })),
      location: activity.location,
      visibility: activity.visibility,
      status: activity.status,
      ...(canUpdate ? { internalNotes: activity.internalNotes } : {}),
      canUpdate,
      canArchive,
      createdAt: activity.createdAt,
      updatedAt: activity.updatedAt,
    };
  }
}
