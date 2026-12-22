import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddWebsitePublicationWorkflow1797638400000 implements MigrationInterface {
  name = 'AddWebsitePublicationWorkflow1797638400000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "diffusion_requests" ADD COLUMN "publish_to_website" boolean NOT NULL DEFAULT false');
    await queryRunner.query('ALTER TABLE "diffusion_requests" ADD COLUMN "publication_status" varchar(24) NOT NULL DEFAULT \'not_requested\'');
    await queryRunner.query('ALTER TABLE "diffusion_requests" ADD COLUMN "publication_approved_at" timestamptz');
    await queryRunner.query('ALTER TABLE "diffusion_requests" ADD COLUMN "publication_approved_by_user_id" uuid');
    await queryRunner.query('ALTER TABLE "diffusion_requests" ADD COLUMN "published_at" timestamptz');
    await queryRunner.query('ALTER TABLE "diffusion_requests" ADD COLUMN "external_publication_id" varchar(160)');
    await queryRunner.query(`
      ALTER TABLE "diffusion_requests"
      ADD CONSTRAINT "CK_diffusion_requests_publication_status"
      CHECK ("publication_status" IN ('not_requested', 'pending_approval', 'approved', 'rejected', 'published'))
    `);
    await queryRunner.query(`
      ALTER TABLE "diffusion_requests"
      ADD CONSTRAINT "FK_diffusion_requests_publication_approved_by"
      FOREIGN KEY ("publication_approved_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL
    `);
    await queryRunner.query('CREATE INDEX "IDX_diffusion_requests_publication_queue" ON "diffusion_requests" ("publish_to_website", "publication_status")');
    await queryRunner.query('ALTER TABLE "diffusion_request_updates" DROP CONSTRAINT "CK_diffusion_request_updates_type"');
    await queryRunner.query(`
      ALTER TABLE "diffusion_request_updates"
      ADD CONSTRAINT "CK_diffusion_request_updates_type"
      CHECK ("type" IN ('note', 'status_changed', 'assigned', 'publication_decision'))
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "diffusion_request_updates" DROP CONSTRAINT "CK_diffusion_request_updates_type"');
    await queryRunner.query(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM "diffusion_request_updates" WHERE "type" = 'publication_decision') THEN
          RAISE EXCEPTION 'Cannot revert website publication workflow while publication decisions exist.';
        END IF;
      END;
      $$;
    `);
    await queryRunner.query(`
      ALTER TABLE "diffusion_request_updates"
      ADD CONSTRAINT "CK_diffusion_request_updates_type"
      CHECK ("type" IN ('note', 'status_changed', 'assigned'))
    `);
    await queryRunner.query('DROP INDEX "IDX_diffusion_requests_publication_queue"');
    await queryRunner.query('ALTER TABLE "diffusion_requests" DROP CONSTRAINT "FK_diffusion_requests_publication_approved_by"');
    await queryRunner.query('ALTER TABLE "diffusion_requests" DROP CONSTRAINT "CK_diffusion_requests_publication_status"');
    await queryRunner.query('ALTER TABLE "diffusion_requests" DROP COLUMN "external_publication_id"');
    await queryRunner.query('ALTER TABLE "diffusion_requests" DROP COLUMN "published_at"');
    await queryRunner.query('ALTER TABLE "diffusion_requests" DROP COLUMN "publication_approved_by_user_id"');
    await queryRunner.query('ALTER TABLE "diffusion_requests" DROP COLUMN "publication_approved_at"');
    await queryRunner.query('ALTER TABLE "diffusion_requests" DROP COLUMN "publication_status"');
    await queryRunner.query('ALTER TABLE "diffusion_requests" DROP COLUMN "publish_to_website"');
  }
}
