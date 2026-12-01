import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMachineHire1796031629558 implements MigrationInterface {
  name = 'AddMachineHire1796031629558';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SEQUENCE "machine_hire_no_seq" START 1`);
    await queryRunner.query(
      `CREATE TYPE "public"."hire_rate_type" AS ENUM('PER_DAY', 'PER_MONTH', 'FIXED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "machine_hires" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "hireNo" character varying(20) NOT NULL, "supplierId" uuid NOT NULL, "siteId" uuid NOT NULL, "replacesMachineId" uuid, "machineDescription" character varying(150) NOT NULL, "fromDate" date NOT NULL, "returnedOn" date, "rateType" "public"."hire_rate_type" NOT NULL, "rate" numeric(14,2) NOT NULL, "totalOverride" numeric(14,2), "billNo" character varying(40), "billFileId" uuid, "notes" character varying(300), "status" "public"."payment_status" NOT NULL DEFAULT 'RECORDED', "voidedAt" TIMESTAMP WITH TIME ZONE, "voidedByName" character varying(150), "voidReason" character varying(300), CONSTRAINT "CHK_machine_hires_returned" CHECK ("returnedOn" IS NULL OR "returnedOn" >= "fromDate"), CONSTRAINT "CHK_machine_hires_override" CHECK ("totalOverride" IS NULL OR ("rateType" = 'PER_MONTH' AND "totalOverride" > 0)), CONSTRAINT "CHK_machine_hires_rate" CHECK ("rate" > 0), CONSTRAINT "PK_6e8624b847ef24db76f9b3ebe69" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_machine_hires_no" ON "machine_hires"  ("hireNo") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_hires_status" ON "machine_hires"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_hires_replaces" ON "machine_hires"  ("replacesMachineId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_hires_site" ON "machine_hires"  ("siteId", "fromDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machine_hires_supplier" ON "machine_hires"  ("supplierId", "fromDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "machine_hire_days" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "hireId" uuid NOT NULL, "date" date NOT NULL, "hours" numeric(4,1), "note" character varying(200), CONSTRAINT "CHK_machine_hire_days_hours" CHECK ("hours" IS NULL OR ("hours" > 0 AND "hours" <= 24)), CONSTRAINT "PK_08422248e52b6b29b798c0b4624" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_machine_hire_days_hire_date" ON "machine_hire_days"  ("hireId", "date") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(`ALTER TABLE "machines" ADD "chargeSiteId" uuid`);
    await queryRunner.query(`ALTER TABLE "supplier_payment_allocations" ADD "hireId" uuid`);
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" DROP CONSTRAINT "FK_b2af679d85bacabc5563c0b2361"`,
    );
    await queryRunner.query(`DROP INDEX "public"."UQ_supplier_payment_allocations"`);
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" ALTER COLUMN "deliveryId" DROP NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_machines_charge_site" ON "machines"  ("chargeSiteId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_payment_allocations_hire" ON "supplier_payment_allocations"  ("hireId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_supplier_payment_allocations_hire" ON "supplier_payment_allocations"  ("paymentId", "hireId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_supplier_payment_allocations" ON "supplier_payment_allocations"  ("paymentId", "deliveryId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "machines" ADD CONSTRAINT "CHK_machines_charge" CHECK ("chargeSiteId" IS NULL OR COALESCE("purchasePrice", 0) > 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" ADD CONSTRAINT "CHK_supplier_payment_allocations_bill" CHECK (("deliveryId" IS NULL) <> ("hireId" IS NULL))`,
    );
    await queryRunner.query(
      `ALTER TABLE "machines" ADD CONSTRAINT "FK_dd23f24daf7ef9e1dac6a198bba" FOREIGN KEY ("chargeSiteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_hires" ADD CONSTRAINT "FK_858c91b3c5a201276c4c7cefd5e" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_hires" ADD CONSTRAINT "FK_7e434f5141c576a63dbe7f482df" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_hires" ADD CONSTRAINT "FK_287c97ad15ecdc9b22bcda02565" FOREIGN KEY ("replacesMachineId") REFERENCES "machines"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" ADD CONSTRAINT "FK_b2af679d85bacabc5563c0b2361" FOREIGN KEY ("deliveryId") REFERENCES "deliveries"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" ADD CONSTRAINT "FK_d2ec5669c9a93a5064f0e3977bb" FOREIGN KEY ("hireId") REFERENCES "machine_hires"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_hire_days" ADD CONSTRAINT "FK_e4a79f3c0f5cef6991608898cc3" FOREIGN KEY ("hireId") REFERENCES "machine_hires"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    // The supplier type for rental companies (once; an existing "Machine hire" type is kept).
    await queryRunner.query(
      `INSERT INTO "supplier_types" ("name", "sortOrder")
       SELECT 'Machine hire', COALESCE((SELECT MAX("sortOrder") FROM "supplier_types"), 0) + 1
        WHERE NOT EXISTS (SELECT 1 FROM "supplier_types"
                           WHERE lower("name") = 'machine hire' AND "deletedAt" IS NULL)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drops the payment data of machine hires: only the owner runs this, after a backup.
    await queryRunner.query(
      `DELETE FROM "supplier_payment_allocations" WHERE "hireId" IS NOT NULL`,
    );
    await queryRunner.query(
      `DELETE FROM "supplier_types" t WHERE lower(t."name") = 'machine hire'
          AND NOT EXISTS (SELECT 1 FROM "suppliers" s WHERE s."typeId" = t.id)`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_hire_days" DROP CONSTRAINT "FK_e4a79f3c0f5cef6991608898cc3"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" DROP CONSTRAINT "FK_d2ec5669c9a93a5064f0e3977bb"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" DROP CONSTRAINT "FK_b2af679d85bacabc5563c0b2361"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_hires" DROP CONSTRAINT "FK_287c97ad15ecdc9b22bcda02565"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_hires" DROP CONSTRAINT "FK_7e434f5141c576a63dbe7f482df"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machine_hires" DROP CONSTRAINT "FK_858c91b3c5a201276c4c7cefd5e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "machines" DROP CONSTRAINT "FK_dd23f24daf7ef9e1dac6a198bba"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" DROP CONSTRAINT "CHK_supplier_payment_allocations_bill"`,
    );
    await queryRunner.query(`ALTER TABLE "machines" DROP CONSTRAINT "CHK_machines_charge"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_supplier_payment_allocations"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_supplier_payment_allocations_hire"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_supplier_payment_allocations_hire"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machines_charge_site"`);
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" ALTER COLUMN "deliveryId" SET NOT NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_supplier_payment_allocations" ON "supplier_payment_allocations" USING btree ("paymentId", "deliveryId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" ADD CONSTRAINT "FK_b2af679d85bacabc5563c0b2361" FOREIGN KEY ("deliveryId") REFERENCES "deliveries"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(`ALTER TABLE "supplier_payment_allocations" DROP COLUMN "hireId"`);
    await queryRunner.query(`ALTER TABLE "machines" DROP COLUMN "chargeSiteId"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_machine_hire_days_hire_date"`);
    await queryRunner.query(`DROP TABLE "machine_hire_days"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_hires_supplier"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_hires_site"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_hires_replaces"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_machine_hires_status"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_machine_hires_no"`);
    await queryRunner.query(`DROP TABLE "machine_hires"`);
    await queryRunner.query(`DROP TYPE "public"."hire_rate_type"`);
    await queryRunner.query(`DROP SEQUENCE "machine_hire_no_seq"`);
  }
}
