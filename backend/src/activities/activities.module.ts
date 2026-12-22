import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { User } from '../auth/entities/user.entity';
import { AuthorizationModule } from '../authorization/authorization.module';
import { Department } from '../authorization/entities/department.entity';
import { Activity } from './entities/activity.entity';
import { ActivityOccurrence } from './entities/activity-occurrence.entity';
import { ActivitiesController } from './activities.controller';
import { ActivitiesRepository } from './repositories/activities.repository';
import { ActivitiesService } from './activities.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([Activity, ActivityOccurrence, Department, User]),
    AuthModule,
    AuthorizationModule,
  ],
  controllers: [ActivitiesController],
  providers: [ActivitiesRepository, ActivitiesService],
})
export class ActivitiesModule {}
