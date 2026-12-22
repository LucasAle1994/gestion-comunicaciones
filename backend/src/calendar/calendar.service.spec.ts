import { BadRequestException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthorizationService } from '../authorization/authorization.service';
import { CalendarService } from './calendar.service';
import { CalendarRepository } from './repositories/calendar.repository';

describe('CalendarService', () => {
  let service: CalendarService;
  let repository: {
    listEvents: ReturnType<typeof vi.fn>;
    findEvent: ReturnType<typeof vi.fn>;
    findOccurrence: ReturnType<typeof vi.fn>;
    findActivity: ReturnType<typeof vi.fn>;
    findDiffusionRequest: ReturnType<typeof vi.fn>;
    findActiveUser: ReturnType<typeof vi.fn>;
    saveEvent: ReturnType<typeof vi.fn>;
    listUserReminders: ReturnType<typeof vi.fn>;
    findReminder: ReturnType<typeof vi.fn>;
    saveReminder: ReturnType<typeof vi.fn>;
  };
  let authorization: { assertPermissions: ReturnType<typeof vi.fn>; hasPermissions: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    repository = {
      listEvents: vi.fn(),
      findEvent: vi.fn(),
      findOccurrence: vi.fn(),
      findActivity: vi.fn(),
      findDiffusionRequest: vi.fn(),
      findActiveUser: vi.fn(),
      saveEvent: vi.fn(),
      listUserReminders: vi.fn(),
      findReminder: vi.fn(),
      saveReminder: vi.fn(),
    };
    authorization = {
      assertPermissions: vi.fn().mockResolvedValue(undefined),
      hasPermissions: vi.fn().mockResolvedValue(true),
    };
    service = new CalendarService(
      repository as unknown as CalendarRepository,
      authorization as unknown as AuthorizationService,
    );
  });

  it('creates a personal reminder directly for an activity occurrence', async () => {
    const startsAt = new Date(Date.now() + 60 * 60 * 1000);
    const scheduledAt = new Date(Date.now() + 30 * 60 * 1000);
    const occurrence = {
      id: 'occurrence-id',
      startsAt,
      status: 'confirmed',
      activity: { title: 'Semana de oración', department: { id: 'department-id' } },
    };
    repository.findOccurrence.mockResolvedValue(occurrence);
    repository.saveReminder.mockImplementation(async (value) => value);

    const result = await service.createMyOccurrenceReminder(
      'occurrence-id',
      { scheduledAt: scheduledAt.toISOString() },
      'user-id',
    );

    expect(repository.saveReminder).toHaveBeenCalledWith(expect.objectContaining({
      event: null,
      occurrence,
      recipient: { id: 'user-id' },
    }));
    expect(result).toEqual(expect.objectContaining({ occurrenceId: 'occurrence-id', status: 'scheduled' }));
  });

  it('requires calendar.manage to create events', async () => {
    authorization.assertPermissions.mockRejectedValueOnce(new Error('forbidden'));
    await expect(
      service.createEvent(
        { title: 'Reunión', startsAt: '2027-03-20T19:00:00-03:00' },
        'user-id',
      ),
    ).rejects.toThrow('forbidden');
    expect(authorization.assertPermissions).toHaveBeenCalledWith('user-id', ['calendar.manage']);
  });

  it('rejects an end date that is not after the start date', async () => {
    await expect(
      service.createEvent(
        {
          title: 'Reunión',
          startsAt: '2027-03-20T19:00:00-03:00',
          endsAt: '2027-03-20T18:00:00-03:00',
        },
        'user-id',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not allow linking an event to two source records', async () => {
    await expect(
      service.createEvent(
        {
          title: 'Reunión',
          startsAt: '2027-03-20T19:00:00-03:00',
          activityId: '11111111-1111-4111-8111-111111111111',
          diffusionRequestId: '22222222-2222-4222-8222-222222222222',
        },
        'user-id',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates an independent event when no source is provided', async () => {
    repository.saveEvent.mockImplementation(async (event) => event);
    repository.findEvent.mockImplementation(async (id) => ({
      id,
      title: 'Reunión',
      description: null,
      startsAt: new Date('2027-03-20T22:00:00.000Z'),
      endsAt: null,
      allDay: false,
      location: null,
      category: null,
      status: 'scheduled',
      activity: null,
      diffusionRequest: null,
      createdBy: { id: 'user-id', displayName: 'Usuario' },
      createdAt: new Date(),
      updatedAt: new Date(),
    }));
    const result = await service.createEvent(
      { title: 'Reunión', startsAt: '2027-03-20T19:00:00-03:00' },
      'user-id',
    );
    expect(result.title).toBe('Reunión');
    expect(repository.saveEvent).toHaveBeenCalledOnce();
  });
});
