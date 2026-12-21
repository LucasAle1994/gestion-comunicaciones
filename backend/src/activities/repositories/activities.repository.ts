import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import { User } from '../../auth/entities/user.entity';
import { Department } from '../../authorization/entities/department.entity';
import { Activity } from '../entities/activity.entity';
import { ActivityOccurrence } from '../entities/activity-occurrence.entity';

@Injectable()
export class ActivitiesRepository {
  constructor(
    @InjectRepository(Activity)
    private readonly activities: Repository<Activity>,
    @InjectRepository(Department)
    private readonly departments: Repository<Department>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
  ) {}

  list(): Promise<Activity[]> {
    return this.activities.find({
      where: { archivedAt: IsNull() },
      relations: { department: true, createdBy: true, responsible: true, occurrences: true },
      order: { startAt: 'ASC', createdAt: 'DESC' },
    });
  }

  findById(id: string): Promise<Activity | null> {
    return this.activities.findOne({
      where: { id, archivedAt: IsNull() },
      relations: { department: true, createdBy: true, responsible: true, occurrences: true },
    });
  }

  findActiveDepartment(id: string): Promise<Department | null> {
    return this.departments.findOne({ where: { id, isActive: true } });
  }

  listActiveDepartments(): Promise<Department[]> {
    return this.departments.find({ where: { isActive: true }, order: { name: 'ASC' } });
  }

  findActiveUser(id: string): Promise<User | null> {
    return this.users.findOne({ where: { id, isActive: true } });
  }

  async saveWithOccurrences(
    activity: Activity,
    occurrenceInputs: Array<{
      startsAt: Date;
      endsAt: Date | null;
      status: ActivityOccurrence['status'];
      notes: string | null;
    }>,
  ): Promise<Activity> {
    await this.activities.manager.transaction(async (manager) => {
      await manager.save(Activity, activity);
      const occurrences = occurrenceInputs.map((input) =>
        manager.create(ActivityOccurrence, { ...input, activity }),
      );
      await manager.save(ActivityOccurrence, occurrences);
    });
    return activity;
  }

  findOccurrence(activityId: string, occurrenceId: string): Promise<ActivityOccurrence | null> {
    return this.activities.manager.getRepository(ActivityOccurrence).findOne({
      where: { id: occurrenceId, activity: { id: activityId } },
      relations: { activity: { department: true } },
    });
  }

  findOccurrenceAt(activityId: string, startsAt: Date, excludeId: string): Promise<ActivityOccurrence | null> {
    return this.activities.manager.getRepository(ActivityOccurrence).findOne({
      where: { activity: { id: activityId }, startsAt, id: Not(excludeId) },
    });
  }

  saveOccurrence(occurrence: ActivityOccurrence): Promise<ActivityOccurrence> {
    return this.activities.manager.getRepository(ActivityOccurrence).save(occurrence);
  }

  save(activity: Activity): Promise<Activity> {
    return this.activities.save(activity);
  }
}
