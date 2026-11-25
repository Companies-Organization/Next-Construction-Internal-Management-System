import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAttendance1795613627774 implements MigrationInterface {
  name = 'AddAttendance1795613627774';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Needed for the no-overlap rule (uuid equality inside a GiST exclusion constraint).
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS btree_gist`);
    await queryRunner.query(
      `CREATE TABLE "site_assignments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "employeeId" uuid NOT NULL, "siteId" uuid NOT NULL, "startDate" date NOT NULL, "endDate" date, "roleOnSite" character varying(60), "notes" character varying(300), CONSTRAINT "CHK_site_assignments_dates" CHECK ("endDate" IS NULL OR "endDate" >= "startDate"), CONSTRAINT "EXCL_site_assignments_no_overlap" EXCLUDE USING gist ("employeeId" WITH =, daterange("startDate", "endDate", '[]') WITH &&) WHERE ("deletedAt" IS NULL), CONSTRAINT "PK_ac635ff3d77cf466068b2d2a07f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_site_assignments_employee" ON "site_assignments"  ("employeeId", "startDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_site_assignments_site" ON "site_assignments"  ("siteId", "startDate") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."attendance_status" AS ENUM('PRESENT', 'HALF_DAY', 'ABSENT', 'LEAVE')`,
    );
    await queryRunner.query(
      `CREATE TABLE "attendance" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "employeeId" uuid NOT NULL, "siteId" uuid NOT NULL, "assignmentId" uuid NOT NULL, "date" date NOT NULL, "status" "public"."attendance_status" NOT NULL, "checkIn" TIME, "checkOut" TIME, "breakMinutes" smallint NOT NULL DEFAULT '60', "workedMinutes" smallint, "otMinutes" smallint NOT NULL DEFAULT '0', "dayFraction" numeric(3,2) NOT NULL, "notes" character varying(300), CONSTRAINT "CHK_attendance_minutes" CHECK ("otMinutes" >= 0 AND ("workedMinutes" IS NULL OR "workedMinutes" >= 0) AND "breakMinutes" >= 0), CONSTRAINT "CHK_attendance_times" CHECK ("checkOut" IS NULL OR ("checkIn" IS NOT NULL AND "checkOut" > "checkIn")), CONSTRAINT "PK_ee0ffe42c1f1a01e72b725c0cb2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_attendance_assignment" ON "attendance"  ("assignmentId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_attendance_site_date" ON "attendance"  ("siteId", "date") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_attendance_employee_date" ON "attendance"  ("employeeId", "date") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_assignments" ADD CONSTRAINT "FK_eab69aa0b4fe5a5d2c4c0eef290" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_assignments" ADD CONSTRAINT "FK_15144b4715719f8a7f2d04ae8fd" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance" ADD CONSTRAINT "FK_07731c02b0333dc9b2678f98213" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance" ADD CONSTRAINT "FK_a221cad4d1b0f871d7573c02380" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance" ADD CONSTRAINT "FK_b076bf711b317186a9d83ef28e7" FOREIGN KEY ("assignmentId") REFERENCES "site_assignments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "attendance" DROP CONSTRAINT "FK_b076bf711b317186a9d83ef28e7"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance" DROP CONSTRAINT "FK_a221cad4d1b0f871d7573c02380"`,
    );
    await queryRunner.query(
      `ALTER TABLE "attendance" DROP CONSTRAINT "FK_07731c02b0333dc9b2678f98213"`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_assignments" DROP CONSTRAINT "FK_15144b4715719f8a7f2d04ae8fd"`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_assignments" DROP CONSTRAINT "FK_eab69aa0b4fe5a5d2c4c0eef290"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_attendance_employee_date"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_attendance_site_date"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_attendance_assignment"`);
    await queryRunner.query(`DROP TABLE "attendance"`);
    await queryRunner.query(`DROP TYPE "public"."attendance_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_site_assignments_site"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_site_assignments_employee"`);
    await queryRunner.query(`DROP TABLE "site_assignments"`);
  }
}
