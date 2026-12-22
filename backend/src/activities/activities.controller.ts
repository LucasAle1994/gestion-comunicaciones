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
import { ActivitiesService } from './activities.service';
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { UpdateActivityOccurrenceDto } from './dto/update-activity-occurrence.dto';
import { CreateActivityOccurrenceDto } from './dto/create-activity-occurrence.dto';

@ApiTags('actividades')
@ApiCookieAuth('access_token')
@Controller('admin/activities')
@UseGuards(JwtAuthGuard)
export class ActivitiesController {
  constructor(private readonly activities: ActivitiesService) {}

  @Get()
  @ApiOperation({ summary: 'Lista las actividades visibles para el usuario autenticado' })
  @ApiOkResponse({ description: 'Actividades según el alcance de sus permisos.' })
  list(@CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>) {
    return this.activities.list(actor.id);
  }

  @Get('departments')
  @ApiOperation({ summary: 'Lista departamentos donde el usuario puede crear actividades' })
  @ApiOkResponse({ description: 'Departamentos activos autorizados para el usuario.' })
  listCreatableDepartments(@CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>) {
    return this.activities.listCreatableDepartments(actor.id);
  }

  @Post()
  @ApiOperation({ summary: 'Registra una actividad para un departamento autorizado' })
  @ApiCreatedResponse({ description: 'Actividad registrada.' })
  create(
    @Body() dto: CreateActivityDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.activities.create(dto, actor.id);
  }

  @Get(':activityId')
  @ApiOperation({ summary: 'Consulta una actividad dentro del alcance del usuario' })
  @ApiOkResponse({ description: 'Detalle de la actividad.' })
  getOne(
    @Param('activityId', new ParseUUIDPipe()) activityId: string,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.activities.getOne(activityId, actor.id);
  }

  @Patch(':activityId')
  @ApiOperation({ summary: 'Actualiza una actividad dentro del departamento autorizado' })
  @ApiOkResponse({ description: 'Actividad actualizada.' })
  update(
    @Param('activityId', new ParseUUIDPipe()) activityId: string,
    @Body() dto: UpdateActivityDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.activities.update(activityId, dto, actor.id);
  }

  @Post(':activityId/occurrences')
  @ApiOperation({ summary: 'Agrega una jornada a una actividad existente' })
  @ApiCreatedResponse({ description: 'Jornada agregada.' })
  addOccurrence(
    @Param('activityId', new ParseUUIDPipe()) activityId: string,
    @Body() dto: CreateActivityOccurrenceDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.activities.addOccurrence(activityId, dto, actor.id);
  }

  @Patch(':activityId/occurrences/:occurrenceId')
  @ApiOperation({ summary: 'Modifica una jornada específica sin alterar las demás' })
  @ApiOkResponse({ description: 'Jornada actualizada.' })
  updateOccurrence(
    @Param('activityId', new ParseUUIDPipe()) activityId: string,
    @Param('occurrenceId', new ParseUUIDPipe()) occurrenceId: string,
    @Body() dto: UpdateActivityOccurrenceDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.activities.updateOccurrence(activityId, occurrenceId, dto, actor.id);
  }

  @Delete(':activityId')
  @ApiOperation({ summary: 'Archiva una actividad sin borrar su historial' })
  @ApiOkResponse({ description: 'Actividad archivada.' })
  archive(
    @Param('activityId', new ParseUUIDPipe()) activityId: string,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.activities.archive(activityId, actor.id);
  }
}
