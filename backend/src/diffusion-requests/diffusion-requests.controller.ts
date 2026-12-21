import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
  BadRequestException,
} from '@nestjs/common';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { AuthenticatedRequest } from '../auth/guards/jwt-auth.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AssignDiffusionRequestDto } from './dto/assign-diffusion-request.dto';
import { CreateDiffusionRequestDto } from './dto/create-diffusion-request.dto';
import { UpdateDiffusionRequestStatusDto } from './dto/update-diffusion-request-status.dto';
import { CreateDiffusionRequestUpdateDto } from './dto/create-diffusion-request-update.dto';
import { UpdateWebsitePublicationDto } from './dto/update-website-publication.dto';
import { DiffusionRequestsService } from './diffusion-requests.service';
import { FilesInterceptor } from '@nestjs/platform-express';
import type { UploadedDiffusionFile } from './uploaded-diffusion-file.type';

@ApiTags('solicitudes de difusión')
@ApiCookieAuth('access_token')
@Controller('admin/diffusion-requests')
@UseGuards(JwtAuthGuard)
export class DiffusionRequestsController {
  constructor(private readonly requests: DiffusionRequestsService) {}

  @Get()
  @ApiOperation({ summary: 'Lista las solicitudes visibles para el usuario autenticado' })
  @ApiOkResponse({ description: 'Solicitudes según el alcance de sus permisos.' })
  list(@CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>) {
    return this.requests.list(actor.id);
  }

  @Get('departments')
  @ApiOperation({ summary: 'Lista departamentos en los que el usuario puede solicitar difusión' })
  listRequestableDepartments(@CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>) {
    return this.requests.listRequestableDepartments(actor.id);
  }

  @Get('assignees')
  @ApiOperation({ summary: 'Lista colaboradores habilitados para recibir solicitudes' })
  listAssignees(@CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>) {
    return this.requests.listAssignees(actor.id);
  }

  @Post()
  @ApiOperation({ summary: 'Crea una solicitud de difusión para un departamento autorizado' })
  @ApiCreatedResponse({ description: 'Solicitud registrada.' })
  create(
    @Body() dto: CreateDiffusionRequestDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.requests.create(dto, actor.id);
  }

  @Post(':requestId/attachments')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['files'],
      properties: {
        files: { type: 'array', items: { type: 'string', format: 'binary' }, description: 'Hasta 10 imágenes JPG, PNG, WebP o archivos PDF; máximo 10 MB por archivo.' },
      },
    },
  })
  @ApiOperation({ summary: 'Adjunta imágenes y documentos PDF a una solicitud' })
  @UseInterceptors(
    FilesInterceptor('files', 10, {
      limits: { files: 10, fileSize: 10 * 1024 * 1024 },
      fileFilter: (_request, file, callback) => {
        const allowed: Record<string, string[]> = {
          'image/jpeg': ['.jpg', '.jpeg'],
          'image/png': ['.png'],
          'image/webp': ['.webp'],
          'application/pdf': ['.pdf'],
        };
        const extension = file.originalname.slice(file.originalname.lastIndexOf('.')).toLowerCase();
        if (!allowed[file.mimetype]?.includes(extension)) {
          callback(new BadRequestException('Solo se permiten imágenes JPG, PNG, WebP y documentos PDF.'), false);
          return;
        }
        callback(null, true);
      },
    }),
  )
  uploadAttachments(
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @UploadedFiles() files: UploadedDiffusionFile[],
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.requests.uploadAttachments(requestId, files ?? [], actor.id);
  }

  @Get('website-publication-queue')
  @ApiOperation({ summary: 'Lista contenido aprobado y pendiente de publicación en la web institucional' })
  listWebsitePublicationQueue(@CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>) {
    return this.requests.listWebsitePublicationQueue(actor.id);
  }

  @Patch(':requestId/website-publication')
  @ApiOperation({ summary: 'Aprueba o rechaza la publicación web sin modificar el estado operativo' })
  updateWebsitePublication(
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Body() dto: UpdateWebsitePublicationDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.requests.decideWebsitePublication(requestId, dto.approved, actor.id);
  }

  @Get(':requestId')
  @ApiOperation({ summary: 'Consulta una solicitud dentro del alcance del usuario' })
  getOne(
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.requests.getOne(requestId, actor.id);
  }

  @Patch(':requestId/assignment')
  @ApiOperation({ summary: 'Asigna una solicitud a un colaborador de Comunicaciones' })
  assign(
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Body() dto: AssignDiffusionRequestDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.requests.assign(requestId, dto.userId, actor.id);
  }

  @Post(':requestId/updates')
  @ApiOperation({ summary: 'Agrega una observación interna al seguimiento de una solicitud' })
  @ApiCreatedResponse({ description: 'Observación registrada.' })
  addUpdate(
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Body() dto: CreateDiffusionRequestUpdateDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.requests.addUpdate(requestId, dto, actor.id);
  }

  @Patch(':requestId/status')
  @ApiOperation({ summary: 'Actualiza el estado de una solicitud autorizada' })
  updateStatus(
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Body() dto: UpdateDiffusionRequestStatusDto,
    @CurrentUser() actor: NonNullable<AuthenticatedRequest['user']>,
  ) {
    return this.requests.updateStatus(requestId, dto.status, actor.id);
  }
}
