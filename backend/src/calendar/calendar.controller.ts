import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CalendarService } from './calendar.service';
import { CreateCalendarEventDto } from './dto/create-calendar-event.dto';
import { CreateCalendarReminderDto } from './dto/create-calendar-reminder.dto';
import { UpdateCalendarEventDto } from './dto/update-calendar-event.dto';

@ApiTags('calendario')
@ApiCookieAuth('access_token')
@Controller('admin/calendar')
@UseGuards(JwtAuthGuard)
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get('events')
  @ApiOperation({ summary: 'Lista eventos del calendario según los permisos del usuario' })
  @ApiOkResponse()
  listEvents(@CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>) {
    return this.calendar.listEvents(actor.id);
  }

  @Post('events')
  @ApiOperation({ summary: 'Crea un evento institucional o vinculado a una actividad/solicitud' })
  @ApiCreatedResponse()
  createEvent(
    @Body() dto: CreateCalendarEventDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.calendar.createEvent(dto, actor.id);
  }

  @Get('events/:eventId')
  @ApiOperation({ summary: 'Consulta un evento del calendario' })
  @ApiOkResponse()
  getEvent(
    @Param('eventId', new ParseUUIDPipe()) eventId: string,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.calendar.getEvent(eventId, actor.id);
  }

  @Patch('events/:eventId')
  @ApiOperation({ summary: 'Actualiza un evento del calendario' })
  @ApiOkResponse()
  updateEvent(
    @Param('eventId', new ParseUUIDPipe()) eventId: string,
    @Body() dto: UpdateCalendarEventDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.calendar.updateEvent(eventId, dto, actor.id);
  }

  @Delete('events/:eventId')
  @ApiOperation({ summary: 'Archiva un evento sin borrar su historial' })
  @ApiOkResponse()
  archiveEvent(
    @Param('eventId', new ParseUUIDPipe()) eventId: string,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.calendar.archiveEvent(eventId, actor.id);
  }

  @Get('notifications/mine')
  @ApiOperation({ summary: 'Lista las notificaciones internas del usuario autenticado' })
  @ApiOkResponse()
  listMyNotifications(@CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>) {
    return this.calendar.listMyNotifications(actor.id);
  }

  @Patch('notifications/:notificationId/read')
  @ApiOperation({ summary: 'Marca una notificación propia como leída' })
  @ApiOkResponse()
  markNotificationRead(
    @Param('notificationId', new ParseUUIDPipe()) notificationId: string,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.calendar.markNotificationRead(notificationId, actor.id);
  }

  @Get('reminders/mine')
  @ApiOperation({ summary: 'Lista los recordatorios pendientes del usuario autenticado' })
  @ApiOkResponse()
  listMyReminders(@CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>) {
    return this.calendar.listMyReminders(actor.id);
  }

  @Post('events/:eventId/reminders')
  @ApiOperation({ summary: 'Programa un recordatorio personal para un evento' })
  @ApiCreatedResponse()
  createMyReminder(
    @Param('eventId', new ParseUUIDPipe()) eventId: string,
    @Body() dto: CreateCalendarReminderDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.calendar.createMyReminder(eventId, dto, actor.id);
  }

  @Post('occurrences/:occurrenceId/reminders')
  @ApiOperation({ summary: 'Programa un recordatorio personal para una jornada de actividad' })
  @ApiCreatedResponse()
  createMyOccurrenceReminder(
    @Param('occurrenceId', new ParseUUIDPipe()) occurrenceId: string,
    @Body() dto: CreateCalendarReminderDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.calendar.createMyOccurrenceReminder(occurrenceId, dto, actor.id);
  }

  @Delete('reminders/:reminderId')
  @ApiOperation({ summary: 'Cancela un recordatorio propio' })
  @ApiOkResponse()
  cancelMyReminder(
    @Param('reminderId', new ParseUUIDPipe()) reminderId: string,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.calendar.cancelMyReminder(reminderId, actor.id);
  }
}
