import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { CalendarModule } from './calendar/calendar.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ActivitiesModule } from './activities/activities.module';
import { AuthorizationModule } from './authorization/authorization.module';
import { AuthModule } from './auth/auth.module';
import { environmentValidationSchema } from './config/environment-validation.schema';
import { DepartmentsModule } from './departments/departments.module';
import { DiffusionRequestsModule } from './diffusion-requests/diffusion-requests.module';
import { HealthModule } from './health/health.module';
import { UserManagementModule } from './users/user-management.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: environmentValidationSchema,
      validationOptions: { libraryOptions: { abortEarly: false, allowUnknown: true } },
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres' as const,
        url: config.getOrThrow<string>('DATABASE_URL'),
        autoLoadEntities: true,
        synchronize: false,
        logging:
          config.get<string>('NODE_ENV') === 'development'
            ? ['warn', 'error']
            : ['error'],
        retryAttempts: 5,
        retryDelay: 3000,
      }),
    }),
    AuthModule,
    AuthorizationModule,
    ActivitiesModule,
    CalendarModule,
    DepartmentsModule,
    DiffusionRequestsModule,
    HealthModule,
    UserManagementModule,
  ],
})
export class AppModule {}
