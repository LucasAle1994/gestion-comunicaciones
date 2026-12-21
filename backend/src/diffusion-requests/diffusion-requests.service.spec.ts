import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthorizationService } from '../authorization/authorization.service';
import { DiffusionRequestsRepository } from './diffusion-requests.repository';
import { DiffusionRequestsService } from './diffusion-requests.service';
import { DiffusionRequestStatus } from './enums/diffusion-request-status.enum';

describe('DiffusionRequestsService', () => {
  let repository: {
    list: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    findActiveDepartment: ReturnType<typeof vi.fn>;
    listActiveDepartments: ReturnType<typeof vi.fn>;
    findActiveUser: ReturnType<typeof vi.fn>;
    listAssignableUsers: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    saveAttachments: ReturnType<typeof vi.fn>;
    saveUpdate: ReturnType<typeof vi.fn>;
    saveRequestAndUpdate: ReturnType<typeof vi.fn>;
    findWebsitePublicationQueue: ReturnType<typeof vi.fn>;
  };
  let authorization: {
    hasPermissions: ReturnType<typeof vi.fn>;
    assertPermissions: ReturnType<typeof vi.fn>;
  };
  let service: DiffusionRequestsService;

  beforeEach(() => {
    repository = {
      list: vi.fn(),
      findById: vi.fn(),
      findActiveDepartment: vi.fn(),
      listActiveDepartments: vi.fn(),
      findActiveUser: vi.fn(),
      listAssignableUsers: vi.fn(),
      save: vi.fn(async (request) => request),
      saveAttachments: vi.fn(async (items) => items),
      saveUpdate: vi.fn(async (update) => ({ ...update, createdAt: new Date() })),
      saveRequestAndUpdate: vi.fn(async (request) => request),
      findWebsitePublicationQueue: vi.fn(),
    };
    authorization = {
      hasPermissions: vi.fn().mockResolvedValue(false),
      assertPermissions: vi.fn().mockResolvedValue(undefined),
    };
    service = new DiffusionRequestsService(
      repository as unknown as DiffusionRequestsRepository,
      authorization as unknown as AuthorizationService,
      { upload: vi.fn(), delete: vi.fn() } as never,
    );
  });

  it('creates a request only after validating permission against the real active department', async () => {
    const department = { id: 'department-1', name: 'Ministerio Joven' };
    const saved = {
      id: 'request-1',
      department,
      createdBy: { id: 'user-1', displayName: 'Referente' },
      assignedTo: null,
      title: 'Anuncio del encuentro',
      description: 'Necesitamos anunciar el encuentro del sábado.',
      requestType: 'social_media',
      desiredDate: null,
      status: DiffusionRequestStatus.SUBMITTED,
      communicationsNotes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    repository.findActiveDepartment.mockResolvedValue(department);
    repository.findById.mockResolvedValue(saved);
    repository.save.mockResolvedValue(saved);

    const result = await service.create({
      departmentId: department.id,
      title: saved.title,
      description: saved.description,
      objective: 'Acercar a los jóvenes de la comunidad.',
      contactName: 'María Pérez',
      contactPhone: '+54 381 555 1234',
      contactEmail: 'maria@example.com',
      eventDate: '2027-01-20',
      location: 'Iglesia Tucumán Centro',
      targetAudience: 'Jóvenes y adolescentes',
      openToPublic: true,
      requestType: 'social_media' as never,
    }, 'user-1');

    expect(authorization.assertPermissions).toHaveBeenCalledWith(
      'user-1',
      ['diffusion_requests.create'],
      department.id,
    );
    expect(result.id).toBe('request-1');
    expect(result.status).toBe(DiffusionRequestStatus.SUBMITTED);
  });

  it('allows an assigned collaborator to update a valid status transition', async () => {
    const request = {
      id: 'request-2',
      department: { id: 'department-1', name: 'Música' },
      createdBy: { id: 'manager-1', displayName: 'Responsable' },
      assignedTo: { id: 'worker-1', displayName: 'Colaborador' },
      title: 'Pieza para redes',
      description: 'Descripción',
      requestType: 'social_media',
      desiredDate: null,
      status: DiffusionRequestStatus.REVIEWING,
      communicationsNotes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    repository.findById.mockResolvedValue(request);
    repository.save.mockImplementation(async (value) => value);

    const result = await service.updateStatus(
      request.id,
      DiffusionRequestStatus.IN_PROGRESS,
      'worker-1',
    );

    expect(result.status).toBe(DiffusionRequestStatus.IN_PROGRESS);
    expect(authorization.assertPermissions).toHaveBeenCalledWith(
      'worker-1',
      ['diffusion_requests.update_status'],
    );
  });


  it('records a status transition in the request history', async () => {
    const request = {
      id: 'request-history-1',
      department: { id: 'department-1', name: 'Música' },
      createdBy: { id: 'manager-1', displayName: 'Responsable' },
      assignedTo: { id: 'worker-1', displayName: 'Colaborador' },
      title: 'Pieza para redes',
      description: 'Descripción',
      requestType: 'social_media',
      desiredDate: null,
      status: DiffusionRequestStatus.REVIEWING,
      communicationsNotes: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    repository.findById.mockResolvedValue(request);
    repository.save.mockImplementation(async (value) => value);

    await service.updateStatus(request.id, DiffusionRequestStatus.IN_PROGRESS, 'worker-1');

    expect(repository.saveRequestAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ status: DiffusionRequestStatus.IN_PROGRESS }),
      expect.objectContaining({
        type: 'status_changed',
        previousStatus: DiffusionRequestStatus.REVIEWING,
        newStatus: DiffusionRequestStatus.IN_PROGRESS,
      }),
    );
  });

  it('rejects invalid status transitions', async () => {
    repository.findById.mockResolvedValue({
      id: 'request-3',
      status: DiffusionRequestStatus.COMPLETED,
      assignedTo: { id: 'worker-1' },
      department: { id: 'department-1' },
    });

    await expect(service.updateStatus(
      'request-3',
      DiffusionRequestStatus.IN_PROGRESS,
      'worker-1',
    )).rejects.toThrow('El cambio de estado solicitado no está permitido.');
  });

  it('does not allow a collaborator to update a request assigned to someone else', async () => {
    repository.findById.mockResolvedValue({
      id: 'request-4',
      status: DiffusionRequestStatus.REVIEWING,
      assignedTo: { id: 'worker-2' },
      department: { id: 'department-1' },
    });

    await expect(service.updateStatus(
      'request-4',
      DiffusionRequestStatus.IN_PROGRESS,
      'worker-1',
    )).rejects.toThrow('Solo podés actualizar solicitudes que te fueron asignadas.');
  });
  it('starts a requested website publication in pending approval without changing the operational status', async () => {
    const department = { id: 'department-public', name: 'Ministerio Joven' };
    const saved = {
      id: 'request-public',
      department,
      createdBy: { id: 'user-1', displayName: 'Referente' },
      assignedTo: null,
      title: 'Encuentro abierto',
      description: 'Invitación abierta para toda la comunidad.',
      objective: 'Invitar a la comunidad.',
      contactName: 'María Pérez',
      contactPhone: '+54 381 555 1234',
      contactEmail: 'maria@example.com',
      eventDate: '2027-01-20',
      eventTime: null,
      location: 'Iglesia',
      targetAudience: 'Comunidad',
      openToPublic: true,
      publicationText: 'Te invitamos al encuentro.',
      publishToWebsite: true,
      publicationStatus: 'pending_approval',
      publicationApprovedAt: null,
      publicationApprovedBy: null,
      publishedAt: null,
      externalPublicationId: null,
      requiredInformation: null,
      requestType: 'announcement',
      desiredDate: null,
      status: DiffusionRequestStatus.SUBMITTED,
      communicationsNotes: null,
      attachments: [],
      updates: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    repository.findActiveDepartment.mockResolvedValue(department);
    repository.save.mockImplementation(async (value) => value);
    repository.findById.mockResolvedValue(saved);

    const result = await service.create({
      departmentId: department.id,
      title: saved.title,
      description: saved.description,
      objective: saved.objective,
      contactName: saved.contactName,
      contactPhone: saved.contactPhone,
      contactEmail: saved.contactEmail,
      eventDate: saved.eventDate,
      location: saved.location,
      targetAudience: saved.targetAudience,
      openToPublic: true,
      publicationText: saved.publicationText,
      publishToWebsite: true,
      requestType: 'announcement' as never,
    }, 'user-1');

    expect(result.publicationStatus).toBe('pending_approval');
    expect(result.status).toBe(DiffusionRequestStatus.SUBMITTED);
  });

  it('does not allow requesting website publication for an internal activity', async () => {
    repository.findActiveDepartment.mockResolvedValue({ id: 'department-1', name: 'Música' });
    await expect(service.create({
      departmentId: 'department-1',
      title: 'Actividad interna',
      description: 'Una actividad solo para miembros de la iglesia.',
      objective: 'Organizar a los participantes.',
      contactName: 'María Pérez',
      contactPhone: '+54 381 555 1234',
      contactEmail: 'maria@example.com',
      eventDate: '2027-01-20',
      location: 'Iglesia',
      targetAudience: 'Miembros',
      openToPublic: false,
      publicationText: 'Texto público',
      publishToWebsite: true,
      requestType: 'announcement' as never,
    }, 'user-1')).rejects.toThrow('Solo se puede solicitar publicación web para actividades abiertas al público.');
  });

  it('approves website publication without changing the operational request status and records the decision', async () => {
    const request = {
      id: 'request-approval',
      department: { id: 'department-1', name: 'Jóvenes' },
      createdBy: { id: 'user-1', displayName: 'Referente' },
      assignedTo: null,
      title: 'Encuentro abierto',
      description: 'Descripción del encuentro.',
      objective: 'Invitar.',
      contactName: 'María',
      contactPhone: '381000000',
      contactEmail: 'maria@example.com',
      eventDate: '2027-01-20',
      eventTime: null,
      location: 'Iglesia',
      targetAudience: 'Comunidad',
      openToPublic: true,
      publicationText: 'Texto de publicación',
      publishToWebsite: true,
      publicationStatus: 'pending_approval',
      publicationApprovedAt: null,
      publicationApprovedBy: null,
      publishedAt: null,
      requiredInformation: null,
      requestType: 'announcement',
      desiredDate: null,
      status: DiffusionRequestStatus.REVIEWING,
      communicationsNotes: null,
      attachments: [],
      updates: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    repository.findById.mockResolvedValue(request);
    repository.saveRequestAndUpdate.mockImplementation(async (value) => value);

    const result = await service.decideWebsitePublication(request.id, true, 'director-1');

    expect(result.publicationStatus).toBe('approved');
    expect(result.status).toBe(DiffusionRequestStatus.REVIEWING);
    expect(repository.saveRequestAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ publicationStatus: 'approved', publicationApprovedBy: { id: 'director-1' } }),
      expect.objectContaining({ type: 'publication_decision', message: expect.stringContaining('aprobada') }),
    );
  });

  it('rejects a website publication decision when no publication was requested', async () => {
    repository.findById.mockResolvedValue({
      id: 'request-no-web',
      publishToWebsite: false,
      publicationStatus: 'not_requested',
    });
    await expect(service.decideWebsitePublication('request-no-web', true, 'director-1'))
      .rejects.toThrow('La solicitud no está pendiente de aprobación para la web institucional.');
  });

  it('returns only approved publication fields and public image attachments from the website queue', async () => {
    repository.findWebsitePublicationQueue.mockResolvedValue([{
      id: 'request-queue',
      title: 'Encuentro comunitario',
      publicationText: 'Te esperamos.',
      publishToWebsite: true,
      publicationStatus: 'approved',
      publicationApprovedAt: new Date(),
      publishedAt: null,
      eventDate: '2027-01-20',
      eventTime: '18:00',
      location: 'Iglesia',
      targetAudience: 'Comunidad',
      department: { name: 'Jóvenes' },
      contactPhone: 'dato-privado',
      communicationsNotes: 'nota interna',
      attachments: [
        { id: 'image-1', originalName: 'flyer.png', mimeType: 'image/png', secureUrl: 'https://cdn.example/flyer.png' },
        { id: 'pdf-1', originalName: 'interno.pdf', mimeType: 'application/pdf', secureUrl: 'https://cdn.example/interno.pdf' },
      ],
    }]);
    authorization.assertPermissions.mockResolvedValue(undefined);

    const result = await service.listWebsitePublicationQueue('director-1');

    expect(result).toHaveLength(1);
    expect(result[0]).not.toHaveProperty('contactPhone');
    expect(result[0]).not.toHaveProperty('communicationsNotes');
    expect(result[0].attachments).toHaveLength(1);
    expect(result[0].attachments[0].mimeType).toBe('image/png');
  });

  it('rejects a website publication without changing the operational request status', async () => {
    const request = {
      id: 'request-rejection',
      department: { id: 'department-1', name: 'Jóvenes' },
      createdBy: { id: 'user-1', displayName: 'Referente' },
      assignedTo: null,
      title: 'Encuentro',
      description: 'Descripción de la actividad.',
      objective: 'Invitar.',
      contactName: 'María',
      contactPhone: '381000000',
      contactEmail: 'maria@example.com',
      eventDate: '2027-01-20',
      eventTime: null,
      location: 'Iglesia',
      targetAudience: 'Comunidad',
      openToPublic: true,
      publicationText: 'Texto de publicación',
      publishToWebsite: true,
      publicationStatus: 'pending_approval',
      publicationApprovedAt: null,
      publicationApprovedBy: null,
      publishedAt: null,
      requiredInformation: null,
      requestType: 'announcement',
      desiredDate: null,
      status: DiffusionRequestStatus.IN_PROGRESS,
      communicationsNotes: null,
      attachments: [],
      updates: [],
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    repository.findById.mockResolvedValue(request);
    repository.saveRequestAndUpdate.mockImplementation(async (value) => value);

    const result = await service.decideWebsitePublication(request.id, false, 'director-1');

    expect(result.publicationStatus).toBe('rejected');
    expect(result.status).toBe(DiffusionRequestStatus.IN_PROGRESS);
    expect(repository.saveRequestAndUpdate).toHaveBeenCalledWith(
      expect.objectContaining({ publicationStatus: 'rejected', publicationApprovedAt: null }),
      expect.objectContaining({ type: 'publication_decision', message: expect.stringContaining('rechazada') }),
    );
  });

});
