import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { Activity } from '../../activities/entities/activity.entity';
import { ActivityOccurrence } from '../../activities/entities/activity-occurrence.entity';
import { DiffusionRequest } from '../../diffusion-requests/entities/diffusion-request.entity';
import { CalendarEvent } from '../entities/calendar-event.entity';
import { CalendarEventReminder } from '../entities/calendar-event-reminder.entity';
import { CalendarNotification } from '../entities/calendar-notification.entity';

@Injectable()
export class CalendarRepository {
  constructor(
    @InjectRepository(CalendarEvent)
    private readonly events: Repository<CalendarEvent>,
    @InjectRepository(CalendarEventReminder)
    private readonly reminders: Repository<CalendarEventReminder>,
    @InjectRepository(CalendarNotification)
    private readonly notifications: Repository<CalendarNotification>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    @InjectRepository(Activity)
    private readonly activities: Repository<Activity>,
    @InjectRepository(ActivityOccurrence)
    private readonly occurrences: Repository<ActivityOccurrence>,
    @InjectRepository(DiffusionRequest)
    private readonly requests: Repository<DiffusionRequest>,
  ) {}

  listEvents(): Promise<CalendarEvent[]> {
    return this.events.find({
      where: { archivedAt: IsNull() },
      relations: {
        createdBy: true,
        activity: { department: true },
        diffusionRequest: { department: true },
      },
      order: { startsAt: 'ASC', createdAt: 'DESC' },
    });
  }

  listActivityOccurrences(): Promise<ActivityOccurrence[]> {
    return this.occurrences.find({
      where: { activity: { archivedAt: IsNull() } },
      relations: { activity: { department: true, createdBy: true } },
      order: { startsAt: 'ASC' },
    });
  }

  findEvent(id: string): Promise<CalendarEvent | null> {
    return this.events.findOne({
      where: { id, archivedAt: IsNull() },
      relations: {
        createdBy: true,
        activity: { department: true },
        diffusionRequest: { department: true },
      },
    });
  }

  findActivity(id: string): Promise<Activity | null> {
    return this.activities.findOne({
      where: { id, archivedAt: IsNull() },
      relations: { department: true },
    });
  }

  findDiffusionRequest(id: string): Promise<DiffusionRequest | null> {
    return this.requests.findOne({
      where: { id },
      relations: { department: true },
    });
  }

  findActiveUser(id: string): Promise<User | null> {
    return this.users.findOne({ where: { id, isActive: true } });
  }

  saveEvent(event: CalendarEvent): Promise<CalendarEvent> {
    return this.events.save(event);
  }

  listUserReminders(userId: string): Promise<CalendarEventReminder[]> {
    return this.reminders.find({
      where: { recipient: { id: userId }, status: 'scheduled', sentAt: IsNull() },
      relations: {
        event: {
          createdBy: true,
          activity: { department: true },
          diffusionRequest: { department: true },
        },
        occurrence: { activity: { department: true, createdBy: true } },
      },
      order: { scheduledAt: 'ASC' },
    });
  }

  findOccurrence(id: string): Promise<ActivityOccurrence | null> {
    return this.occurrences.findOne({
      where: { id, activity: { archivedAt: IsNull() } },
      relations: { activity: { department: true, createdBy: true } },
    });
  }

  findReminder(id: string): Promise<CalendarEventReminder | null> {
    return this.reminders.findOne({
      where: { id },
      relations: { recipient: true, event: true, occurrence: { activity: { department: true, createdBy: true } } },
    });
  }

  saveReminder(reminder: CalendarEventReminder): Promise<CalendarEventReminder> {
    return this.reminders.save(reminder);
  }

  listUserNotifications(userId: string): Promise<CalendarNotification[]> {
    return this.notifications.find({
      where: { recipient: { id: userId } },
      relations: { event: true, occurrence: { activity: true } },
      order: { createdAt: 'DESC' },
      take: 50,
    });
  }

  findNotification(id: string): Promise<CalendarNotification | null> {
    return this.notifications.findOne({ where: { id }, relations: { recipient: true } });
  }

  saveNotification(notification: CalendarNotification): Promise<CalendarNotification> {
    return this.notifications.save(notification);
  }
}
