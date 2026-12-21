import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { User } from '../auth/entities/user.entity';
import { ActivityOccurrence } from '../activities/entities/activity-occurrence.entity';
import { AuthorizationService } from '../authorization/authorization.service';
import { CreateCalendarEventDto } from './dto/create-calendar-event.dto';
import { CreateCalendarReminderDto } from './dto/create-calendar-reminder.dto';
import { UpdateCalendarEventDto } from './dto/update-calendar-event.dto';
import { CalendarEvent } from './entities/calendar-event.entity';
import { CalendarEventReminder } from './entities/calendar-event-reminder.entity';
import { CalendarEventStatus } from './enums/calendar-event-status.enum';
import { CalendarRepository } from './repositories/calendar.repository';

@Injectable()
export class CalendarService {
  constructor(
    private readonly repository: CalendarRepository,
    private readonly authorization: AuthorizationService,
  ) {}

  async listEvents(actorId: string) {
    const [events, occurrences] = await Promise.all([
      this.repository.listEvents(),
      this.repository.listActivityOccurrences(),
    ]);
    const visibleEvents: CalendarEvent[] = [];
    for (const event of events) {
      // Activity dates now come from their occurrences, not manually linked calendar rows.
      if (!event.activity && await this.canReadEvent(event, actorId)) visibleEvents.push(event);
    }
    const visibleOccurrences: ActivityOccurrence[] = [];
    for (const occurrence of occurrences) {
      if (await this.authorization.hasPermissions(
        actorId,
        ['calendar.read'],
        occurrence.activity.department.id,
      )) visibleOccurrences.push(occurrence);
    }
    return [
      ...visibleEvents.map((event) => this.toEventView(event)),
      ...visibleOccurrences.map((occurrence) => this.toOccurrenceView(occurrence)),
    ].sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  }

  async getEvent(id: string, actorId: string) {
    const event = await this.repository.findEvent(id);
    if (!event || !(await this.canReadEvent(event, actorId))) {
      throw new NotFoundException('No se encontró el evento del calendario.');
    }
    return this.toEventView(event);
  }

  async createEvent(dto: CreateCalendarEventDto, actorId: string) {
    await this.authorization.assertPermissions(actorId, ['calendar.manage']);
    if (dto.activityId && dto.diffusionRequestId) {
      throw new BadRequestException('Un evento sólo puede vincularse a una actividad o a una solicitud, no a ambas.');
    }

    const { startsAt, endsAt } = this.parseDateRange(dto.startsAt, dto.endsAt);
    const activity = dto.activityId ? await this.repository.findActivity(dto.activityId) : null;
    if (dto.activityId && !activity) throw new NotFoundException('No se encontró la actividad vinculada.');
    const diffusionRequest = dto.diffusionRequestId
      ? await this.repository.findDiffusionRequest(dto.diffusionRequestId)
      : null;
    if (dto.diffusionRequestId && !diffusionRequest) {
      throw new NotFoundException('No se encontró la solicitud de difusión vinculada.');
    }

    const event = Object.assign(new CalendarEvent(), {
      id: randomUUID(),
      title: dto.title.trim(),
      description: dto.description?.trim() || null,
      startsAt,
      endsAt,
      allDay: dto.allDay ?? false,
      location: dto.location?.trim() || null,
      category: dto.category?.trim() || null,
      status: CalendarEventStatus.SCHEDULED,
      createdBy: { id: actorId } as User,
      activity,
      diffusionRequest,
      archivedAt: null,
    });
    const saved = await this.repository.saveEvent(event);
    const complete = await this.repository.findEvent(saved.id);
    if (!complete) throw new NotFoundException('No se pudo recuperar el evento creado.');
    return this.toEventView(complete);
  }

  async updateEvent(id: string, dto: UpdateCalendarEventDto, actorId: string) {
    await this.authorization.assertPermissions(actorId, ['calendar.manage']);
    const event = await this.repository.findEvent(id);
    if (!event) throw new NotFoundException('No se encontró el evento del calendario.');

    const activityId = dto.activityId !== undefined ? dto.activityId : event.activity?.id;
    const requestId = dto.diffusionRequestId !== undefined
      ? dto.diffusionRequestId
      : event.diffusionRequest?.id;
    if (activityId && requestId) {
      throw new BadRequestException('Un evento sólo puede vincularse a una actividad o a una solicitud, no a ambas.');
    }

    if (dto.activityId !== undefined) {
      event.activity = dto.activityId ? await this.repository.findActivity(dto.activityId) : null;
      if (dto.activityId && !event.activity) throw new NotFoundException('No se encontró la actividad vinculada.');
    }
    if (dto.diffusionRequestId !== undefined) {
      event.diffusionRequest = dto.diffusionRequestId
        ? await this.repository.findDiffusionRequest(dto.diffusionRequestId)
        : null;
      if (dto.diffusionRequestId && !event.diffusionRequest) {
        throw new NotFoundException('No se encontró la solicitud de difusión vinculada.');
      }
    }

    const nextStart = dto.startsAt !== undefined ? new Date(dto.startsAt) : event.startsAt;
    const nextEnd = dto.endsAt !== undefined
      ? (dto.endsAt ? new Date(dto.endsAt) : null)
      : event.endsAt;
    this.assertDateRange(nextStart, nextEnd);

    if (dto.title !== undefined) event.title = dto.title.trim();
    if (dto.description !== undefined) event.description = dto.description.trim() || null;
    if (dto.startsAt !== undefined) event.startsAt = nextStart;
    if (dto.endsAt !== undefined) event.endsAt = nextEnd;
    if (dto.allDay !== undefined) event.allDay = dto.allDay;
    if (dto.location !== undefined) event.location = dto.location.trim() || null;
    if (dto.category !== undefined) event.category = dto.category.trim() || null;
    if (dto.status !== undefined && dto.status !== event.status) {
      this.assertStatusTransition(event.status, dto.status);
      event.status = dto.status;
    }

    const saved = await this.repository.saveEvent(event);
    const complete = await this.repository.findEvent(saved.id);
    if (!complete) throw new NotFoundException('No se pudo recuperar el evento actualizado.');
    return this.toEventView(complete);
  }

  async archiveEvent(id: string, actorId: string) {
    await this.authorization.assertPermissions(actorId, ['calendar.manage']);
    const event = await this.repository.findEvent(id);
    if (!event) throw new NotFoundException('No se encontró el evento del calendario.');
    event.archivedAt = new Date();
    await this.repository.saveEvent(event);
    return { id: event.id, archived: true };
  }

  async listMyReminders(actorId: string) {
    const reminders = await this.repository.listUserReminders(actorId);
    const visible: {
      id: string;
      event: { id: string; title: string; startsAt: Date };
      scheduledAt: Date;
      status: 'scheduled' | 'cancelled';
    }[] = [];
    for (const reminder of reminders) {
      if (reminder.event && await this.canReadEvent(reminder.event, actorId)) {
        visible.push({
          id: reminder.id,
          event: { id: reminder.event.id, title: reminder.event.title, startsAt: reminder.event.startsAt },
          scheduledAt: reminder.scheduledAt,
          status: reminder.status,
        });
      } else if (reminder.occurrence && await this.authorization.hasPermissions(
        actorId, ['calendar.read'], reminder.occurrence.activity.department.id,
      )) {
        visible.push({
          id: reminder.id,
          event: { id: reminder.occurrence.id, title: reminder.occurrence.activity.title, startsAt: reminder.occurrence.startsAt },
          scheduledAt: reminder.scheduledAt,
          status: reminder.status,
        });
      }
    }
    return visible;
  }

  async listMyNotifications(actorId: string) {
    const notifications = await this.repository.listUserNotifications(actorId);
    return notifications.map((notification) => ({
      id: notification.id,
      title: notification.title,
      message: notification.message,
      readAt: notification.readAt,
      createdAt: notification.createdAt,
      event: notification.event
        ? { id: notification.event.id, title: notification.event.title, startsAt: notification.event.startsAt }
        : notification.occurrence
          ? { id: notification.occurrence.id, title: notification.occurrence.activity.title, startsAt: notification.occurrence.startsAt }
          : null,
    }));
  }

  async markNotificationRead(id: string, actorId: string) {
    const notification = await this.repository.findNotification(id);
    if (!notification || notification.recipient.id !== actorId) {
      throw new NotFoundException('No se encontró la notificación.');
    }
    if (!notification.readAt) {
      notification.readAt = new Date();
      await this.repository.saveNotification(notification);
    }
    return { id: notification.id, read: true };
  }

  async createMyReminder(eventId: string, dto: CreateCalendarReminderDto, actorId: string) {
    const event = await this.repository.findEvent(eventId);
    if (!event || !(await this.canReadEvent(event, actorId))) {
      throw new NotFoundException('No se encontró el evento del calendario.');
    }
    if (event.status !== CalendarEventStatus.SCHEDULED) {
      throw new BadRequestException('Sólo se pueden programar recordatorios para eventos pendientes.');
    }
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date()) {
      throw new BadRequestException('El recordatorio debe programarse para una fecha futura válida.');
    }
    if (scheduledAt >= event.startsAt) {
      throw new BadRequestException('El recordatorio debe programarse antes del inicio del evento.');
    }

    const reminder = Object.assign(new CalendarEventReminder(), {
      id: randomUUID(),
      event,
      occurrence: null,
      recipient: { id: actorId } as User,
      scheduledAt,
      status: 'scheduled' as const,
      cancelledAt: null,
      sentAt: null,
    });
    const saved = await this.repository.saveReminder(reminder);
    return { id: saved.id, eventId: event.id, scheduledAt: saved.scheduledAt, status: saved.status };
  }

  async createMyOccurrenceReminder(occurrenceId: string, dto: CreateCalendarReminderDto, actorId: string) {
    const occurrence = await this.repository.findOccurrence(occurrenceId);
    if (!occurrence || !(await this.authorization.hasPermissions(
      actorId, ['calendar.read'], occurrence.activity.department.id,
    ))) {
      throw new NotFoundException('No se encontró la jornada del calendario.');
    }
    if (!['planned', 'confirmed'].includes(occurrence.status)) {
      throw new BadRequestException('Sólo se pueden programar recordatorios para jornadas pendientes.');
    }
    const scheduledAt = new Date(dto.scheduledAt);
    if (Number.isNaN(scheduledAt.getTime()) || scheduledAt <= new Date()) {
      throw new BadRequestException('El recordatorio debe programarse para una fecha futura válida.');
    }
    if (scheduledAt >= occurrence.startsAt) {
      throw new BadRequestException('El recordatorio debe programarse antes del inicio de la jornada.');
    }

    const reminder = Object.assign(new CalendarEventReminder(), {
      id: randomUUID(),
      event: null,
      occurrence,
      recipient: { id: actorId } as User,
      scheduledAt,
      status: 'scheduled' as const,
      cancelledAt: null,
      sentAt: null,
    });
    const saved = await this.repository.saveReminder(reminder);
    return { id: saved.id, occurrenceId: occurrence.id, scheduledAt: saved.scheduledAt, status: saved.status };
  }

  async cancelMyReminder(id: string, actorId: string) {
    const reminder = await this.repository.findReminder(id);
    if (!reminder || reminder.recipient.id !== actorId) {
      throw new NotFoundException('No se encontró el recordatorio.');
    }
    if (reminder.status === 'cancelled') {
      throw new BadRequestException('El recordatorio ya está cancelado.');
    }
    reminder.status = 'cancelled';
    reminder.cancelledAt = new Date();
    await this.repository.saveReminder(reminder);
    return { id: reminder.id, cancelled: true };
  }

  private toOccurrenceView(occurrence: ActivityOccurrence) {
    const activity = occurrence.activity;
    return {
      id: occurrence.id,
      title: activity.title,
      description: activity.description,
      startsAt: occurrence.startsAt,
      endsAt: occurrence.endsAt,
      allDay: false,
      location: activity.location,
      category: activity.category,
      status: occurrence.status,
      source: {
        type: 'activity',
        id: activity.id,
        occurrenceId: occurrence.id,
        title: activity.title,
        department: { id: activity.department.id, name: activity.department.name },
      },
      createdBy: { id: activity.createdBy.id, displayName: activity.createdBy.displayName },
      createdAt: occurrence.createdAt,
      updatedAt: occurrence.updatedAt,
    };
  }

  private async canReadEvent(event: CalendarEvent, actorId: string): Promise<boolean> {
    const departmentId = event.activity?.department?.id ?? event.diffusionRequest?.department?.id;
    return this.authorization.hasPermissions(actorId, ['calendar.read'], departmentId);
  }

  private assertStatusTransition(current: CalendarEventStatus, next: CalendarEventStatus): void {
    const transitions: Record<CalendarEventStatus, CalendarEventStatus[]> = {
      [CalendarEventStatus.SCHEDULED]: [CalendarEventStatus.COMPLETED, CalendarEventStatus.CANCELLED],
      [CalendarEventStatus.COMPLETED]: [],
      [CalendarEventStatus.CANCELLED]: [],
    };
    if (!transitions[current].includes(next)) {
      throw new BadRequestException('El cambio de estado solicitado no está permitido.');
    }
  }

  private parseDateRange(startsAtValue: string, endsAtValue?: string) {
    const startsAt = new Date(startsAtValue);
    const endsAt = endsAtValue ? new Date(endsAtValue) : null;
    this.assertDateRange(startsAt, endsAt);
    return { startsAt, endsAt };
  }

  private assertDateRange(startsAt: Date, endsAt: Date | null): void {
    if (Number.isNaN(startsAt.getTime()) || (endsAt && Number.isNaN(endsAt.getTime()))) {
      throw new BadRequestException('Las fechas del evento no son válidas.');
    }
    if (endsAt && endsAt <= startsAt) {
      throw new BadRequestException('La finalización debe ser posterior al inicio.');
    }
  }

  private toEventView(event: CalendarEvent) {
    return {
      id: event.id,
      title: event.title,
      description: event.description,
      startsAt: event.startsAt,
      endsAt: event.endsAt,
      allDay: event.allDay,
      location: event.location,
      category: event.category,
      status: event.status,
      source: event.activity
        ? { type: 'activity', id: event.activity.id, title: event.activity.title, department: { id: event.activity.department.id, name: event.activity.department.name } }
        : event.diffusionRequest
          ? { type: 'diffusion_request', id: event.diffusionRequest.id, title: event.diffusionRequest.title, department: { id: event.diffusionRequest.department.id, name: event.diffusionRequest.department.name } }
          : null,
      createdBy: { id: event.createdBy.id, displayName: event.createdBy.displayName },
      createdAt: event.createdAt,
      updatedAt: event.updatedAt,
    };
  }
}
