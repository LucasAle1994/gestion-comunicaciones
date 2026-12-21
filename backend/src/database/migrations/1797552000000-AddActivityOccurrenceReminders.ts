import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddActivityOccurrenceReminders1797552000000 implements MigrationInterface {
  name = 'AddActivityOccurrenceReminders1797552000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "calendar_event_reminders" ALTER COLUMN "calendar_event_id" DROP NOT NULL');
    await queryRunner.query('ALTER TABLE "calendar_notifications" ALTER COLUMN "calendar_event_id" DROP NOT NULL');

    await queryRunner.query('ALTER TABLE "calendar_event_reminders" ADD COLUMN "activity_occurrence_id" uuid');
    await queryRunner.query('ALTER TABLE "calendar_notifications" ADD COLUMN "activity_occurrence_id" uuid');

    await queryRunner.query(`
      ALTER TABLE "calendar_event_reminders"
      ADD CONSTRAINT "FK_calendar_event_reminders_occurrence"
      FOREIGN KEY ("activity_occurrence_id") REFERENCES "activity_occurrences"("id") ON DELETE CASCADE
    `);
    await queryRunner.query(`
      ALTER TABLE "calendar_notifications"
      ADD CONSTRAINT "FK_calendar_notifications_occurrence"
      FOREIGN KEY ("activity_occurrence_id") REFERENCES "activity_occurrences"("id") ON DELETE CASCADE
    `);

    await queryRunner.query(`
      ALTER TABLE "calendar_event_reminders"
      ADD CONSTRAINT "CK_calendar_event_reminders_source"
      CHECK (
        ("calendar_event_id" IS NOT NULL AND "activity_occurrence_id" IS NULL)
        OR ("calendar_event_id" IS NULL AND "activity_occurrence_id" IS NOT NULL)
      )
    `);
    await queryRunner.query(`
      ALTER TABLE "calendar_notifications"
      ADD CONSTRAINT "CK_calendar_notifications_source"
      CHECK (
        ("calendar_event_id" IS NOT NULL AND "activity_occurrence_id" IS NULL)
        OR ("calendar_event_id" IS NULL AND "activity_occurrence_id" IS NOT NULL)
      )
    `);

    await queryRunner.query('CREATE INDEX "IDX_calendar_event_reminders_occurrence" ON "calendar_event_reminders" ("activity_occurrence_id")');
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM "calendar_event_reminders" WHERE "activity_occurrence_id" IS NOT NULL)
          OR EXISTS (SELECT 1 FROM "calendar_notifications" WHERE "activity_occurrence_id" IS NOT NULL) THEN
          RAISE EXCEPTION 'Cannot remove activity occurrence reminders while occurrence reminders or notifications exist.';
        END IF;
      END
      $$
    `);

    await queryRunner.query('DROP INDEX "IDX_calendar_event_reminders_occurrence"');
    await queryRunner.query('ALTER TABLE "calendar_notifications" DROP CONSTRAINT "CK_calendar_notifications_source"');
    await queryRunner.query('ALTER TABLE "calendar_event_reminders" DROP CONSTRAINT "CK_calendar_event_reminders_source"');
    await queryRunner.query('ALTER TABLE "calendar_notifications" DROP CONSTRAINT "FK_calendar_notifications_occurrence"');
    await queryRunner.query('ALTER TABLE "calendar_event_reminders" DROP CONSTRAINT "FK_calendar_event_reminders_occurrence"');
    await queryRunner.query('ALTER TABLE "calendar_notifications" DROP COLUMN "activity_occurrence_id"');
    await queryRunner.query('ALTER TABLE "calendar_event_reminders" DROP COLUMN "activity_occurrence_id"');
    await queryRunner.query('ALTER TABLE "calendar_notifications" ALTER COLUMN "calendar_event_id" SET NOT NULL');
    await queryRunner.query('ALTER TABLE "calendar_event_reminders" ALTER COLUMN "calendar_event_id" SET NOT NULL');
  }
}
