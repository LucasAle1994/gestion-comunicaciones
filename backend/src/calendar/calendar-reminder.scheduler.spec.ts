import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DataSource } from 'typeorm';
import { CalendarReminderScheduler } from './calendar-reminder.scheduler';
import { CalendarEventReminder } from './entities/calendar-event-reminder.entity';

describe('CalendarReminderScheduler', () => {
  let scheduler: CalendarReminderScheduler;
  let dataSource: { isInitialized: boolean; transaction: ReturnType<typeof vi.fn> };
  let reminder: CalendarEventReminder;
  let reminderRepository: { createQueryBuilder: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn> };
  let notificationRepository: { create: ReturnType<typeof vi.fn>; save: ReturnType<typeof vi.fn> };
  let queryBuilder: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    reminder = {
      id: 'reminder-id',
      occurrence: null,
      event: {
        id: 'event-id',
        title: 'Campaña de salud',
        startsAt: new Date('2027-04-10T12:00:00.000Z'),
      } as CalendarEventReminder['event'],
      recipient: { id: 'user-id', isActive: true } as CalendarEventReminder['recipient'],
      scheduledAt: new Date('2027-04-10T10:00:00.000Z'),
      status: 'scheduled',
      cancelledAt: null,
      sentAt: null,
      createdAt: new Date('2027-04-09T12:00:00.000Z'),
      updatedAt: new Date('2027-04-09T12:00:00.000Z'),
    };
    queryBuilder = {
      innerJoinAndSelect: vi.fn().mockReturnThis(),
      leftJoinAndSelect: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      andWhere: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      take: vi.fn().mockReturnThis(),
      setLock: vi.fn().mockReturnThis(),
      setOnLocked: vi.fn().mockReturnThis(),
      getMany: vi.fn().mockResolvedValue([reminder]),
    };
    reminderRepository = {
      createQueryBuilder: vi.fn().mockReturnValue(queryBuilder),
      save: vi.fn().mockImplementation(async (value) => value),
    };
    notificationRepository = {
      create: vi.fn().mockImplementation((value) => value),
      save: vi.fn().mockImplementation(async (value) => value),
    };
    const manager = {
      getRepository: vi.fn((entity: unknown) =>
        entity === CalendarEventReminder ? reminderRepository : notificationRepository,
      ),
    };
    dataSource = {
      isInitialized: true,
      transaction: vi.fn(async (callback: (value: unknown) => Promise<number>) => callback(manager)),
    };
    scheduler = new CalendarReminderScheduler(dataSource as unknown as DataSource);
  });

  it('filters inactive recipients without replacing the condition when adding reminder criteria', async () => {
    const now = new Date('2027-04-10T10:00:00.000Z');
    await expect(scheduler.processDueReminders(now)).resolves.toBe(1);

    expect(queryBuilder.where).toHaveBeenCalledOnce();
    expect(queryBuilder.where).toHaveBeenCalledWith('recipient.isActive = true');
    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      'reminder.status = :status',
      { status: 'scheduled' },
    );
    expect(queryBuilder.setLock).toHaveBeenCalledWith('pessimistic_write');
    expect(queryBuilder.setOnLocked).toHaveBeenCalledWith('skip_locked');
    expect(notificationRepository.create).toHaveBeenCalledWith(expect.objectContaining({
      recipient: reminder.recipient,
      event: reminder.event,
      reminder,
      title: 'Recordatorio de calendario',
      readAt: null,
    }));
    expect(notificationRepository.save).toHaveBeenCalledOnce();
    expect(reminder.sentAt).toEqual(now);
    expect(reminderRepository.save).toHaveBeenCalledWith(reminder);
  });

  it('does not query the database when the connection is unavailable', async () => {
    dataSource.isInitialized = false;
    await expect(scheduler.processDueReminders()).resolves.toBe(0);
    expect(dataSource.transaction).not.toHaveBeenCalled();
  });
});
