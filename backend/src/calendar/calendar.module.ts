import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Activity } from '../activities/entities/activity.entity';
import { ActivityOccurrence } from '../activities/entities/activity-occurrence.entity';
import { AuthModule } from '../auth/auth.module';
import { User } from '../auth/entities/user.entity';
import { AuthorizationModule } from '../authorization/authorization.module';
import { DiffusionRequest } from '../diffusion-requests/entities/diffusion-request.entity';
import { CalendarController } from './calendar.controller';
import { CalendarService } from './calendar.service';
import { CalendarReminderScheduler } from './calendar-reminder.scheduler';
import { CalendarEvent } from './entities/calendar-event.entity';
import { CalendarEventReminder } from './entities/calendar-event-reminder.entity';
import { CalendarNotification } from './entities/calendar-notification.entity';
import { CalendarRepository } from './repositories/calendar.repository';

@Module({
  imports: [
    TypeOrmModule.forFeature([CalendarEvent, CalendarEventReminder, CalendarNotification, User, Activity, ActivityOccurrence, DiffusionRequest]),
    AuthModule,
    AuthorizationModule,
  ],
  controllers: [CalendarController],
  providers: [CalendarRepository, CalendarService, CalendarReminderScheduler],
})
export class CalendarModule {}
