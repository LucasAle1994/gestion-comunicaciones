import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthorizationService } from '../authorization/authorization.service';
import { ActivitiesRepository } from './repositories/activities.repository';
import { ActivitiesService } from './activities.service';
import { ActivityStatus } from './enums/activity-status.enum';

describe('ActivitiesService', () => {
  let repository: {
    list: ReturnType<typeof vi.fn>;
    listActiveDepartments: ReturnType<typeof vi.fn>;
    findById: ReturnType<typeof vi.fn>;
    findOccurrence: ReturnType<typeof vi.fn>;
    findOccurrenceAt: ReturnType<typeof vi.fn>;
    saveOccurrence: ReturnType<typeof vi.fn>;
    findActiveDepartment: ReturnType<typeof vi.fn>;
    findActiveUser: ReturnType<typeof vi.fn>;
    save: ReturnType<typeof vi.fn>;
    saveWithOccurrences: ReturnType<typeof vi.fn>;
  };
  let authorization: {
    hasPermissions: ReturnType<typeof vi.fn>;
    assertPermissions: ReturnType<typeof vi.fn>;
  };
  let service: ActivitiesService;

  beforeEach(() => {
    repository = {
      list: vi.fn().mockResolvedValue([]),
      listActiveDepartments: vi.fn().mockResolvedValue([
        { id: 'department-1', name: 'Ministerio Joven' },
        { id: 'department-2', name: 'Ministerio de Salud' },
      ]),
      findById: vi.fn(),
      findOccurrence: vi.fn(),
      findOccurrenceAt: vi.fn().mockResolvedValue(null),
      saveOccurrence: vi.fn(async (occurrence) => occurrence),
      findActiveDepartment: vi.fn().mockResolvedValue({
        id: 'department-1',
        name: 'Ministerio Joven',
      }),
      findActiveUser: vi.fn().mockResolvedValue({
        id: 'responsible-1',
        displayName: 'Responsable',
      }),
      save: vi.fn(async (activity) => activity),
      saveWithOccurrences: vi.fn(async (activity) => activity),
    };
    authorization = {
      hasPermissions: vi.fn().mockResolvedValue(true),
      assertPermissions: vi.fn().mockResolvedValue(undefined),
    };
    service = new ActivitiesService(
      repository as unknown as ActivitiesRepository,
      authorization as unknown as AuthorizationService,
    );
  });

  it('returns only departments where the user can create activities', async () => {
    authorization.hasPermissions.mockImplementation(
      async (_actorId, _permissions, departmentId) => departmentId === 'department-1',
    );

    const result = await service.listCreatableDepartments('actor-1');

    expect(result).toEqual([{ id: 'department-1', name: 'Ministerio Joven' }]);
  });

  it('creates an activity with planned status and department from the database', async () => {
    repository.findById.mockImplementation(async (id) => ({
      id,
      department: { id: 'department-1', name: 'Ministerio Joven' },
      createdBy: { id: 'actor-1', displayName: 'Creador' },
      responsible: null,
      title: 'Encuentro de jóvenes',
      status: ActivityStatus.PLANNED,
      startAt: new Date('2027-02-14T22:00:00.000Z'),
      endAt: null,
      occurrences: [{
        id: 'occurrence-1',
        startsAt: new Date('2027-02-14T22:00:00.000Z'),
        endsAt: null,
        status: ActivityStatus.PLANNED,
        notes: null,
      }],
    }));

    const result = await service.create(
      {
        departmentId: 'department-1',
        title: ' Encuentro de jóvenes ',
        startAt: '2027-02-14T19:00:00-03:00',
      },
      'actor-1',
    );

    expect(authorization.assertPermissions).toHaveBeenCalledWith(
      'actor-1',
      ['activities.create'],
      'department-1',
    );
    expect(result.status).toBe(ActivityStatus.PLANNED);
    expect(result.title).toBe('Encuentro de jóvenes');
    expect(repository.saveWithOccurrences).toHaveBeenCalledOnce();
    expect(repository.saveWithOccurrences).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Encuentro de jóvenes' }),
      [expect.objectContaining({
        startsAt: new Date('2027-02-14T22:00:00.000Z'),
        status: ActivityStatus.PLANNED,
      })],
    );
  });

  it('rejects an end date that is not after the start date', async () => {
    await expect(
      service.create(
        {
          departmentId: 'department-1',
          title: 'Actividad válida',
          startAt: '2027-02-14T19:00:00-03:00',
          endAt: '2027-02-14T18:00:00-03:00',
        },
        'actor-1',
      ),
    ).rejects.toThrow('La fecha de finalización debe ser posterior al inicio.');
  });

  it('does not allow a department manager to update an activity outside their scope', async () => {
    repository.findById.mockResolvedValue({
      id: 'activity-1',
      department: { id: 'department-other', name: 'Otro departamento' },
      status: ActivityStatus.PLANNED,
    });
    authorization.assertPermissions.mockRejectedValue(new Error('forbidden'));

    await expect(
      service.update('activity-1', { title: 'Cambio' }, 'actor-1'),
    ).rejects.toThrow('forbidden');

    expect(authorization.assertPermissions).toHaveBeenCalledWith(
      'actor-1',
      ['activities.update'],
      'department-other',
    );
  });

  it('rejects invalid status transitions', async () => {
    repository.findById.mockResolvedValue({
      id: 'activity-1',
      department: { id: 'department-1', name: 'Ministerio Joven' },
      status: ActivityStatus.COMPLETED,
      startAt: new Date('2027-02-14T22:00:00.000Z'),
      endAt: null,
    });

    await expect(
      service.update('activity-1', { status: ActivityStatus.PLANNED }, 'actor-1'),
    ).rejects.toThrow('El cambio de estado solicitado no está permitido.');
  });


  it('creates one activity with multiple ordered occurrences', async () => {
    repository.findById.mockImplementation(async (id) => ({
      id,
      department: { id: 'department-1', name: 'Ministerio Joven' },
      createdBy: { id: 'actor-1', displayName: 'Creador' },
      responsible: null,
      title: 'Semana de oración',
      status: ActivityStatus.PLANNED,
      startAt: new Date('2027-02-15T23:00:00.000Z'),
      endAt: new Date('2027-02-16T00:00:00.000Z'),
      occurrences: [],
    }));

    await service.create({
      departmentId: 'department-1',
      title: 'Semana de oración',
      startAt: '2027-02-15T20:00:00-03:00',
      occurrences: [
        { startsAt: '2027-02-16T20:00:00-03:00', endsAt: '2027-02-16T21:00:00-03:00' },
        { startsAt: '2027-02-15T20:00:00-03:00', endsAt: '2027-02-15T21:00:00-03:00' },
      ],
    }, 'actor-1');

    const [, occurrences] = repository.saveWithOccurrences.mock.calls[0];
    expect(occurrences).toHaveLength(2);
    expect(occurrences[0].startsAt.toISOString()).toBe('2027-02-15T23:00:00.000Z');
    expect(occurrences[1].startsAt.toISOString()).toBe('2027-02-16T23:00:00.000Z');
  });

  it('rejects duplicate occurrence start times when creating an activity', async () => {
    await expect(service.create({
      departmentId: 'department-1',
      title: 'Semana de oración',
      startAt: '2027-02-15T20:00:00-03:00',
      occurrences: [
        { startsAt: '2027-02-15T20:00:00-03:00' },
        { startsAt: '2027-02-15T20:00:00-03:00' },
      ],
    }, 'actor-1')).rejects.toThrow(
      'No puede haber dos jornadas con el mismo horario de inicio.',
    );
    expect(repository.saveWithOccurrences).not.toHaveBeenCalled();
  });

  it('rejects moving an occurrence to a start time already used by another occurrence', async () => {
    repository.findOccurrence.mockResolvedValue({
      id: 'occurrence-1',
      startsAt: new Date('2027-02-14T22:00:00.000Z'),
      endsAt: null,
      status: ActivityStatus.PLANNED,
      notes: null,
      activity: { id: 'activity-1', department: { id: 'department-1', name: 'Ministerio Joven' } },
    });
    repository.findOccurrenceAt.mockResolvedValue({ id: 'occurrence-2' });

    await expect(service.updateOccurrence('activity-1', 'occurrence-1', {
      startsAt: '2027-02-15T19:00:00-03:00',
    }, 'actor-1')).rejects.toThrow('Ya existe otra jornada con ese horario de inicio.');
    expect(repository.saveOccurrence).not.toHaveBeenCalled();
  });

  it('keeps occurrence status transitions consistent with activity status rules', async () => {
    repository.findOccurrence.mockResolvedValue({
      id: 'occurrence-1',
      startsAt: new Date('2027-02-14T22:00:00.000Z'),
      endsAt: null,
      status: ActivityStatus.COMPLETED,
      notes: null,
      activity: { id: 'activity-1', department: { id: 'department-1', name: 'Ministerio Joven' } },
    });

    await expect(service.updateOccurrence('activity-1', 'occurrence-1', {
      status: ActivityStatus.PLANNED,
    }, 'actor-1')).rejects.toThrow('El cambio de estado solicitado no está permitido.');
    expect(repository.saveOccurrence).not.toHaveBeenCalled();
  });

  it('archives activities instead of deleting historical records', async () => {
    repository.findById.mockResolvedValue({
      id: 'activity-1',
      department: { id: 'department-1', name: 'Ministerio Joven' },
      archivedAt: null,
    });

    const result = await service.archive('activity-1', 'actor-1');

    expect(result).toEqual({ id: 'activity-1', archived: true });
    expect(repository.save).toHaveBeenCalledWith(
      expect.objectContaining({ archivedAt: expect.any(Date) }),
    );
  });
});
