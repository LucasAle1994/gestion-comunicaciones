import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateActivityOccurrences1797465600000 implements MigrationInterface {
  name = 'CreateActivityOccurrences1797465600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "activity_occurrences" (
        "id" uuid NOT NULL,
        "activity_id" uuid NOT NULL,
        "starts_at" timestamptz NOT NULL,
        "ends_at" timestamptz,
        "status" varchar(24) NOT NULL DEFAULT 'planned',
        "notes" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_activity_occurrences_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_activity_occurrences_activity" FOREIGN KEY ("activity_id")
          REFERENCES "activities"("id") ON DELETE CASCADE,
        CONSTRAINT "CK_activity_occurrences_date_range"
          CHECK ("ends_at" IS NULL OR "ends_at" > "starts_at"),
        CONSTRAINT "CK_activity_occurrences_status"
          CHECK ("status" IN ('planned', 'confirmed', 'completed', 'cancelled'))
      )
    `);

    await queryRunner.query(
      'CREATE INDEX "IDX_activity_occurrences_activity_start" ON "activity_occurrences" ("activity_id", "starts_at")',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_activity_occurrences_status_start" ON "activity_occurrences" ("status", "starts_at")',
    );

    // Preserve every existing activity date as its first occurrence.
    await queryRunner.query(`
      INSERT INTO "activity_occurrences" (
        "id", "activity_id", "starts_at", "ends_at", "status", "created_at", "updated_at"
      )
      SELECT
        gen_random_uuid(), "id", "start_at", "end_at", "status", "created_at", "updated_at"
      FROM "activities"
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "activities" AS activity
      SET "start_at" = occurrence."starts_at",
          "end_at" = occurrence."ends_at"
      FROM (
        SELECT DISTINCT ON ("activity_id") "activity_id", "starts_at", "ends_at"
        FROM "activity_occurrences"
        ORDER BY "activity_id", "starts_at" ASC
      ) AS occurrence
      WHERE activity."id" = occurrence."activity_id"
    `);
    await queryRunner.query('DROP TABLE "activity_occurrences"');
  }
}
