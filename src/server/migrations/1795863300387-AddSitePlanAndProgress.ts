import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSitePlanAndProgress1795863300387 implements MigrationInterface {
  name = 'AddSitePlanAndProgress1795863300387';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "site_plan_tasks" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "siteId" uuid NOT NULL, "title" character varying(150) NOT NULL, "details" character varying(1000), "startDate" date NOT NULL, "endDate" date NOT NULL, "sortOrder" integer NOT NULL DEFAULT '0', "doneAt" TIMESTAMP WITH TIME ZONE, "doneBy" uuid, "doneByName" character varying(150), CONSTRAINT "CHK_site_plan_tasks_done" CHECK (("doneAt" IS NULL) = ("doneByName" IS NULL)), CONSTRAINT "CHK_site_plan_tasks_dates" CHECK ("endDate" >= "startDate"), CONSTRAINT "PK_f1fa6ef2e93a991cd508ae170cb" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_site_plan_tasks_site" ON "site_plan_tasks"  ("siteId", "startDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "site_daily_progress" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "siteId" uuid NOT NULL, "workDate" date NOT NULL, "description" character varying(1000) NOT NULL, "labourerCount" smallint NOT NULL, "savedByName" character varying(150) NOT NULL, "photoFileIds" uuid array NOT NULL DEFAULT '{}', CONSTRAINT "CHK_site_daily_progress_photos" CHECK (cardinality("photoFileIds") <= 10), CONSTRAINT "CHK_site_daily_progress_count" CHECK ("labourerCount" BETWEEN 0 AND 999), CONSTRAINT "PK_186b63d39cf008f826176b2b9d9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_site_daily_progress_day" ON "site_daily_progress"  ("siteId", "workDate") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "employeeId" uuid`);
    await queryRunner.query(`ALTER TYPE "public"."file_purpose" ADD VALUE 'PROGRESS_PHOTO'`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_users_employee" ON "users"  ("employeeId") WHERE "employeeId" IS NOT NULL AND "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "CHK_users_employee" CHECK ("employeeId" IS NULL OR "role" = 'SITE_SUPERVISOR')`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_a7191f881489123fab6c8e52738" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_plan_tasks" ADD CONSTRAINT "FK_f9528725c3e6892475d4f567d39" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_daily_progress" ADD CONSTRAINT "FK_871cff371919d74c6c350cb262d" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "site_daily_progress" DROP CONSTRAINT "FK_871cff371919d74c6c350cb262d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_plan_tasks" DROP CONSTRAINT "FK_f9528725c3e6892475d4f567d39"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "FK_a7191f881489123fab6c8e52738"`);
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "CHK_users_employee"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_users_employee"`);
    await queryRunner.query(
      `CREATE TYPE "public"."file_purpose_old" AS ENUM('EMPLOYEE_PHOTO', 'EMPLOYEE_NIC', 'SITE_PHOTO', 'PAYMENT_SLIP', 'MACHINE_PHOTO', 'MAINTENANCE_BILL', 'SUPPLIER_BILL')`,
    );
    await queryRunner.query(
      `ALTER TABLE "stored_files" ALTER COLUMN "purpose" TYPE "public"."file_purpose_old" USING "purpose"::"text"::"public"."file_purpose_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."file_purpose"`);
    await queryRunner.query(`ALTER TYPE "public"."file_purpose_old" RENAME TO "file_purpose"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "employeeId"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_site_daily_progress_day"`);
    await queryRunner.query(`DROP TABLE "site_daily_progress"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_site_plan_tasks_site"`);
    await queryRunner.query(`DROP TABLE "site_plan_tasks"`);
  }
}
