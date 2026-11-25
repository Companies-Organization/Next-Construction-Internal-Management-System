import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMachines1795611735027 implements MigrationInterface {
  name = 'AddMachines1795611735027';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // MCH-0001 numbers: never reused, safe under concurrent inserts.
    await queryRunner.query(`CREATE SEQUENCE "machine_no_seq" START 1`);
    await queryRunner.query(
      `CREATE TABLE "machine_categories" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "name" character varying(60) NOT NULL, "description" character varying(255), "isActive" boolean NOT NULL DEFAULT true, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_8ab0803abf8741d4651e6bfeaaa" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_machine_categories_name" ON "machine_categories"  ("name") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(`CREATE TYPE "public"."meter_unit" AS ENUM('NONE', 'HOURS', 'KM')`);
    await queryRunner.query(
      `CREATE TYPE "public"."machine_status" AS ENUM('WORKING', 'UNDER_REPAIR', 'BROKEN', 'MISSING', 'LOST', 'DISPOSED')`,
    );
    await queryRunner.query(`CREATE TYPE "public"."location_type" AS ENUM('STORE', 'SITE')`);
    await queryRunner.query(
      `CREATE TABLE "machines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "machineNo" character varying(20) NOT NULL, "name" character varying(120) NOT NULL, "categoryId" uuid NOT NULL, "brand" character varying(60), "model" character varying(60), "serialNo" character varying(60), "registrationNo" character varying(20), "purchaseDate" date, "purchasePrice" numeric(14,2), "purchasedFrom" character varying(120), "purchaseLocation" character varying(120), "warrantyUntil" date, "meterUnit" "public"."meter_unit" NOT NULL DEFAULT 'NONE', "meterReading" numeric(12,1), "nextServiceDate" date, "nextServiceMeter" numeric(12,1), "status" "public"."machine_status" NOT NULL DEFAULT 'WORKING', "locationType" "public"."location_type" NOT NULL DEFAULT 'STORE', "siteId" uuid, "conditionNotes" character varying(500), "photoFileIds" uuid array NOT NULL DEFAULT '{}', "notes" text, CONSTRAINT "CHK_machines_money" CHECK ("purchasePrice" IS NULL OR "purchasePrice" >= 0), CONSTRAINT "CHK_machines_location" CHECK (("locationType" = 'SITE') = ("siteId" IS NOT NULL)), CONSTRAINT "PK_7b0817c674bb984650c5274e713" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_machines_machine_no" ON "machines"  ("machineNo") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_machines_category" ON "machines"  ("categoryId") `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_machines_registration" ON "machines"  ("registrationNo") WHERE "registrationNo" IS NOT NULL AND "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_machines_serial" ON "machines"  ("serialNo") WHERE "serialNo" IS NOT NULL AND "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machines_location" ON "machines"  ("locationType", "siteId") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_machines_status" ON "machines"  ("status") `);
    await queryRunner.query(
      `CREATE TYPE "public"."maintenance_type" AS ENUM('SERVICE', 'REPAIR', 'INSPECTION')`,
    );
    await queryRunner.query(
      `CREATE TABLE "machine_maintenance" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "machineId" uuid NOT NULL, "date" date NOT NULL, "type" "public"."maintenance_type" NOT NULL, "description" character varying(500) NOT NULL, "cost" numeric(14,2) NOT NULL DEFAULT '0', "vendor" character varying(120), "meterReading" numeric(12,1), "nextServiceDate" date, "nextServiceMeter" numeric(12,1), "billFileId" uuid, CONSTRAINT "CHK_maintenance_cost" CHECK ("cost" >= 0), CONSTRAINT "PK_ef452df618ab078cbe60d9d47f0" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_maintenance_machine" ON "machine_maintenance"  ("machineId", "date") `,
    );
    await queryRunner.query(
      `CREATE TABLE "machine_movements" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "machineId" uuid NOT NULL, "movedOn" date NOT NULL, "fromType" "public"."location_type", "fromSiteId" uuid, "toType" "public"."location_type" NOT NULL, "toSiteId" uuid, "movedByEmployeeId" uuid, "reason" character varying(300), CONSTRAINT "CHK_movement_to" CHECK (("toType" = 'SITE') = ("toSiteId" IS NOT NULL)), CONSTRAINT "CHK_movement_from" CHECK (("fromType" IS NULL AND "fromSiteId" IS NULL) OR ("fromType" = 'SITE') = ("fromSiteId" IS NOT NULL)), CONSTRAINT "PK_fa68414c6f94558ffa3c4c9bc22" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_movements_from_site" ON "machine_movements"  ("fromSiteId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_movements_to_site" ON "machine_movements"  ("toSiteId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_movements_mover" ON "machine_movements"  ("movedByEmployeeId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_movements_machine" ON "machine_movements"  ("machineId", "movedOn") `,
    );
    await queryRunner.query(
      `CREATE TABLE "machine_status_events" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "machineId" uuid NOT NULL, "date" date NOT NULL, "fromStatus" "public"."machine_status", "toStatus" "public"."machine_status" NOT NULL, "reason" character varying(500), "lastSeen" character varying(200), "disposalValue" numeric(14,2), CONSTRAINT "PK_f7cdcb5299edea14b3bfa7b180b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_status_events_machine" ON "machine_status_events"  ("machineId", "date") `,
    );
    await queryRunner.query(`ALTER TYPE "public"."file_purpose" ADD VALUE 'MACHINE_PHOTO'`);
    await queryRunner.query(`ALTER TYPE "public"."file_purpose" ADD VALUE 'MAINTENANCE_BILL'`);
    await queryRunner.query(
      `ALTER TABLE "machines" ADD CONSTRAINT "FK_b6558a588b377406d7e344d006d" FOREIGN KEY ("categoryId") REFERENCES "machine_categories"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machines" ADD CONSTRAINT "FK_6b6353e0757321986645d527fc2" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_maintenance" ADD CONSTRAINT "FK_c89738078426c3c5347d697cdbb" FOREIGN KEY ("machineId") REFERENCES "machines"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_movements" ADD CONSTRAINT "FK_a35d6238bee37bba4d81bad1aad" FOREIGN KEY ("machineId") REFERENCES "machines"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_movements" ADD CONSTRAINT "FK_70b4125ca427500669a74c6c77f" FOREIGN KEY ("fromSiteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_movements" ADD CONSTRAINT "FK_b5209a916d0e75b160c7b126f67" FOREIGN KEY ("toSiteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_movements" ADD CONSTRAINT "FK_6941c20cb83c971ab99ea615027" FOREIGN KEY ("movedByEmployeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_status_events" ADD CONSTRAINT "FK_9dcf7d0231d4dad5cd942bdf967" FOREIGN KEY ("machineId") REFERENCES "machines"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "machine_status_events" DROP CONSTRAINT "FK_9dcf7d0231d4dad5cd942bdf967"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_movements" DROP CONSTRAINT "FK_6941c20cb83c971ab99ea615027"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_movements" DROP CONSTRAINT "FK_b5209a916d0e75b160c7b126f67"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_movements" DROP CONSTRAINT "FK_70b4125ca427500669a74c6c77f"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_movements" DROP CONSTRAINT "FK_a35d6238bee37bba4d81bad1aad"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_maintenance" DROP CONSTRAINT "FK_c89738078426c3c5347d697cdbb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machines" DROP CONSTRAINT "FK_6b6353e0757321986645d527fc2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machines" DROP CONSTRAINT "FK_b6558a588b377406d7e344d006d"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."file_purpose_old" AS ENUM('EMPLOYEE_PHOTO', 'EMPLOYEE_NIC', 'SITE_PHOTO', 'PAYMENT_SLIP')`,
    );
    await queryRunner.query(
      `ALTER TABLE "stored_files" ALTER COLUMN "purpose" TYPE "public"."file_purpose_old" USING "purpose"::"text"::"public"."file_purpose_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."file_purpose"`);
    await queryRunner.query(`ALTER TYPE "public"."file_purpose_old" RENAME TO "file_purpose"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_status_events_machine"`);
    await queryRunner.query(`DROP TABLE "machine_status_events"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_movements_machine"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_movements_mover"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_movements_to_site"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_movements_from_site"`);
    await queryRunner.query(`DROP TABLE "machine_movements"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_maintenance_machine"`);
    await queryRunner.query(`DROP TABLE "machine_maintenance"`);
    await queryRunner.query(`DROP TYPE "public"."maintenance_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machines_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machines_location"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_machines_serial"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_machines_registration"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machines_category"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_machines_machine_no"`);
    await queryRunner.query(`DROP TABLE "machines"`);
    await queryRunner.query(`DROP TYPE "public"."meter_unit"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_machine_categories_name"`);
    await queryRunner.query(`DROP TABLE "machine_categories"`);
    await queryRunner.query(`DROP TYPE "public"."machine_status"`);
    await queryRunner.query(`DROP TYPE "public"."location_type"`);
    await queryRunner.query(`DROP SEQUENCE "machine_no_seq"`);
  }
}
