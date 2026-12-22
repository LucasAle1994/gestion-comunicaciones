import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { CalendarEventReminder } from './entities/calendar-event-reminder.entity';
import { CalendarNotification } from './entities/calendar-notification.entity';
import { CalendarEventStatus } from './enums/calendar-event-status.enum';

@Injectable()
export class CalendarReminderScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CalendarReminderScheduler.name);
  private timer: NodeJS.Timeout | undefined;
  private running = false;
  private readonly intervalMs = this.readInterval();

  constructor(private readonly dataSource: DataSource) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.processDueReminders(), this.intervalMs);
    this.timer.unref();
    void this.processDueReminders();
    this.logger.log(`Recordatorios automáticos activos (intervalo: ${this.intervalMs} ms).`);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async processDueReminders(now = new Date()): Promise<number> {
    if (this.running || !this.dataSource.isInitialized) return 0;
    this.running = true;
    try {
      return await this.dataSource.transaction(async (manager) => {
        const remindersRepository = manager.getRepository(CalendarEventReminder);
        const dueReminders = await remindersRepository
          .createQueryBuilder('reminder')
          .leftJoinAndSelect('reminder.event', 'event')
          .leftJoinAndSelect('reminder.occurrence', 'occurrence')
          .leftJoinAndSelect('occurrence.activity', 'activity')
          .innerJoinAndSelect('reminder.recipient', 'recipient')
          .where('recipient.isActive = true')
          .andWhere('reminder.status = :status', { status: 'scheduled' })
          .andWhere('reminder.sentAt IS NULL')
          .andWhere('reminder.scheduledAt <= :now', { now })
          .andWhere(
            '((event.id IS NOT NULL AND event.status = :eventStatus AND event.archivedAt IS NULL AND reminder.scheduledAt < event.startsAt) OR (occurrence.id IS NOT NULL AND occurrence.status IN (:...occurrenceStatuses) AND activity.archivedAt IS NULL AND reminder.scheduledAt < occurrence.startsAt))',
            { eventStatus: CalendarEventStatus.SCHEDULED, occurrenceStatuses: ['planned', 'confirmed'] },
          )
          .orderBy('reminder.scheduledAt', 'ASC')
          .take(100)
          .setLock('pessimistic_write')
          .setOnLocked('skip_locked')
          .getMany();

        if (dueReminders.length === 0) return 0;
        const notifications = manager.getRepository(CalendarNotification);
        for (const reminder of dueReminders) {
          const notification = notifications.create({
            id: randomUUID(),
            recipient: reminder.recipient,
            event: reminder.event,
            occurrence: reminder.occurrence,
            reminder,
            title: reminder.occurrence ? 'Recordatorio de actividad' : 'Recordatorio de calendario',
            message: `La actividad o evento "${reminder.event?.title ?? reminder.occurrence?.activity.title}" está próximo.`,
            readAt: null,
          });
          await notifications.save(notification);
          reminder.sentAt = now;
          await remindersRepository.save(reminder);
        }
        return dueReminders.length;
      });
    } catch (error) {
      this.logger.error(
        'No se pudieron procesar los recordatorios pendientes.',
        error instanceof Error ? error.stack : String(error),
      );
      return 0;
    } finally {
      this.running = false;
    }
  }

  private readInterval(): number {
    const configured = Number(process.env.CALENDAR_REMINDER_POLL_INTERVAL_MS ?? 30000);
    return Number.isInteger(configured) && configured >= 5000 ? configured : 30000;
  }
}
