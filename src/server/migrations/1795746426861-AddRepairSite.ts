import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRepairSite1795746426861 implements MigrationInterface {
  name = 'AddRepairSite1795746426861';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "machine_maintenance" ADD "siteId" uuid`);
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_maintenance_site" ON "machine_maintenance"  ("siteId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_maintenance" ADD CONSTRAINT "FK_564fc165d32011443ad4cc7dece" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    // Existing records keep the site they were counted for until now: where the machine's
    // last move on or before that date put it. Past site costs therefore do not change.
    await queryRunner.query(`
      UPDATE "machine_maintenance" mm SET "siteId" = (
        SELECT CASE WHEN mv."toType" = 'SITE' THEN mv."toSiteId" END
          FROM "machine_movements" mv
         WHERE mv."machineId" = mm."machineId" AND mv."movedOn" <= mm.date AND mv."deletedAt" IS NULL
         ORDER BY mv."movedOn" DESC, mv."createdAt" DESC LIMIT 1)`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "machine_maintenance" DROP CONSTRAINT "FK_564fc165d32011443ad4cc7dece"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_maintenance_site"`);
    await queryRunner.query(`ALTER TABLE "machine_maintenance" DROP COLUMN "siteId"`);
  }
}
