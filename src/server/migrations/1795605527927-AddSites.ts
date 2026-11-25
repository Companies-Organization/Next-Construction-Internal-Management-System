import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSites1795605527927 implements MigrationInterface {
  name = 'AddSites1795605527927';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // SITE-0001 and RCPT-00001 numbers: never reused, safe under concurrent inserts.
    await queryRunner.query(`CREATE SEQUENCE "site_no_seq" START 1`);
    await queryRunner.query(`CREATE SEQUENCE "receipt_no_seq" START 1`);
    await queryRunner.query(
      `CREATE TABLE "contract_types" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "name" character varying(60) NOT NULL, "description" character varying(255), "isActive" boolean NOT NULL DEFAULT true, "sortOrder" integer NOT NULL DEFAULT '0', "includesMaterials" boolean NOT NULL DEFAULT false, CONSTRAINT "PK_5b568d39e833de527bca6d2a64d" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_contract_types_name" ON "contract_types"  ("name") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(`CREATE TYPE "public"."stage_basis" AS ENUM('PERCENT', 'FIXED')`);
    await queryRunner.query(
      `CREATE TABLE "site_payment_stages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "siteId" uuid NOT NULL, "sortOrder" integer NOT NULL, "name" character varying(100) NOT NULL, "basis" "public"."stage_basis" NOT NULL, "percent" numeric(6,3), "amount" numeric(14,2) NOT NULL, "dueDate" date, "milestone" character varying(200), CONSTRAINT "PK_1da00827f0bcbbda7c6ded8007c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_site_payment_stages_site" ON "site_payment_stages"  ("siteId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "site_work_types" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "name" character varying(60) NOT NULL, "description" character varying(255), "isActive" boolean NOT NULL DEFAULT true, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_4428a305267d56861759049a76e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_site_work_types_name" ON "site_work_types"  ("name") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."site_status" AS ENUM('NOT_STARTED', 'IN_PROGRESS', 'ON_HOLD', 'COMPLETED', 'CANCELLED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "sites" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "siteNo" character varying(20) NOT NULL, "name" character varying(150) NOT NULL, "clientId" uuid NOT NULL, "workTypeId" uuid NOT NULL, "contractTypeId" uuid NOT NULL, "status" "public"."site_status" NOT NULL DEFAULT 'NOT_STARTED', "supervisorId" uuid, "addressLine" character varying(255) NOT NULL, "city" character varying(80) NOT NULL, "district" character varying(40) NOT NULL, "province" character varying(40) NOT NULL, "mapUrl" character varying(500), "startDate" date, "expectedEndDate" date, "actualEndDate" date, "contractValue" numeric(14,2) NOT NULL, "budget" numeric(14,2), "description" text, "photoFileIds" uuid array NOT NULL DEFAULT '{}', CONSTRAINT "PK_4f5eccb1dfde10c9170502595a7" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_sites_site_no" ON "sites"  ("siteNo") `);
    await queryRunner.query(`CREATE INDEX "IDX_sites_client" ON "sites"  ("clientId") `);
    await queryRunner.query(`CREATE INDEX "IDX_sites_supervisor" ON "sites"  ("supervisorId") `);
    await queryRunner.query(
      `CREATE INDEX "IDX_sites_location" ON "sites"  ("province", "district", "city") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_sites_status" ON "sites"  ("status") `);
    await queryRunner.query(
      `CREATE TABLE "site_variations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "siteId" uuid NOT NULL, "date" date NOT NULL, "description" character varying(300) NOT NULL, "amount" numeric(14,2) NOT NULL, CONSTRAINT "PK_ebadc13bf9f5e2c5a9ef024c9ed" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_site_variations_site" ON "site_variations"  ("siteId") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."payment_method" AS ENUM('CASH', 'BANK_TRANSFER', 'CHEQUE')`,
    );
    await queryRunner.query(`CREATE TYPE "public"."payment_status" AS ENUM('RECORDED', 'VOIDED')`);
    await queryRunner.query(
      `CREATE TABLE "client_payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "receiptNo" character varying(20) NOT NULL, "siteId" uuid NOT NULL, "clientId" uuid NOT NULL, "stageId" uuid, "variationId" uuid, "paymentDate" date NOT NULL, "amount" numeric(14,2) NOT NULL, "method" "public"."payment_method" NOT NULL, "referenceNo" character varying(60), "chequeNo" character varying(30), "chequeBank" character varying(80), "chequeDate" date, "slipFileId" uuid, "notes" text, "status" "public"."payment_status" NOT NULL DEFAULT 'RECORDED', "voidedAt" TIMESTAMP WITH TIME ZONE, "voidedByName" character varying(150), "voidReason" character varying(300), CONSTRAINT "PK_e7a0d65da19e18571b00b8a862c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_client_payments_receipt_no" ON "client_payments"  ("receiptNo") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_client_payments_stage" ON "client_payments"  ("stageId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_client_payments_variation" ON "client_payments"  ("variationId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_client_payments_client" ON "client_payments"  ("clientId", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_client_payments_site" ON "client_payments"  ("siteId", "status") `,
    );
    await queryRunner.query(`ALTER TYPE "public"."file_purpose" ADD VALUE 'SITE_PHOTO'`);
    await queryRunner.query(`ALTER TYPE "public"."file_purpose" ADD VALUE 'PAYMENT_SLIP'`);
    await queryRunner.query(
      `ALTER TABLE "site_payment_stages" ADD CONSTRAINT "FK_42102f1cae46797507d8b070042" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sites" ADD CONSTRAINT "FK_848fd46b5b68d16657c944f7bc6" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sites" ADD CONSTRAINT "FK_18aef9f46351061c123e1325a07" FOREIGN KEY ("workTypeId") REFERENCES "site_work_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sites" ADD CONSTRAINT "FK_c879bdb47d9f4b107f2a2866707" FOREIGN KEY ("contractTypeId") REFERENCES "contract_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "sites" ADD CONSTRAINT "FK_ba0652fe178a1808209fa735cb3" FOREIGN KEY ("supervisorId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_variations" ADD CONSTRAINT "FK_f046369077a1b592ce3d9b0ab1d" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payments" ADD CONSTRAINT "FK_9172bdd2023dcf6484c7c139058" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payments" ADD CONSTRAINT "FK_b528e259d639d11ac25ccd1fd47" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payments" ADD CONSTRAINT "FK_ba84922a72a789964c0b146258b" FOREIGN KEY ("stageId") REFERENCES "site_payment_stages"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payments" ADD CONSTRAINT "FK_aa2983fe68ced0d85a3659fe306" FOREIGN KEY ("variationId") REFERENCES "site_variations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    // Money rules enforced by the database too, not just the app.
    await queryRunner.query(
      `ALTER TABLE "sites" ADD CONSTRAINT "CHK_sites_money" CHECK ("contractValue" >= 0 AND ("budget" IS NULL OR "budget" >= 0))`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_payment_stages" ADD CONSTRAINT "CHK_stage_amount" CHECK ("amount" >= 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_variations" ADD CONSTRAINT "CHK_variation_amount" CHECK ("amount" > 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payments" ADD CONSTRAINT "CHK_payment_amount" CHECK ("amount" > 0)`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payments" ADD CONSTRAINT "CHK_payment_target" CHECK ("stageId" IS NULL OR "variationId" IS NULL)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "client_payments" DROP CONSTRAINT "CHK_payment_target"`);
    await queryRunner.query(`ALTER TABLE "client_payments" DROP CONSTRAINT "CHK_payment_amount"`);
    await queryRunner.query(`ALTER TABLE "site_variations" DROP CONSTRAINT "CHK_variation_amount"`);
    await queryRunner.query(`ALTER TABLE "site_payment_stages" DROP CONSTRAINT "CHK_stage_amount"`);
    await queryRunner.query(`ALTER TABLE "sites" DROP CONSTRAINT "CHK_sites_money"`);
    await queryRunner.query(
      `ALTER TABLE "client_payments" DROP CONSTRAINT "FK_aa2983fe68ced0d85a3659fe306"`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payments" DROP CONSTRAINT "FK_ba84922a72a789964c0b146258b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payments" DROP CONSTRAINT "FK_b528e259d639d11ac25ccd1fd47"`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payments" DROP CONSTRAINT "FK_9172bdd2023dcf6484c7c139058"`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_variations" DROP CONSTRAINT "FK_f046369077a1b592ce3d9b0ab1d"`,
    );
    await queryRunner.query(`ALTER TABLE "sites" DROP CONSTRAINT "FK_ba0652fe178a1808209fa735cb3"`);
    await queryRunner.query(`ALTER TABLE "sites" DROP CONSTRAINT "FK_c879bdb47d9f4b107f2a2866707"`);
    await queryRunner.query(`ALTER TABLE "sites" DROP CONSTRAINT "FK_18aef9f46351061c123e1325a07"`);
    await queryRunner.query(`ALTER TABLE "sites" DROP CONSTRAINT "FK_848fd46b5b68d16657c944f7bc6"`);
    await queryRunner.query(
      `ALTER TABLE "site_payment_stages" DROP CONSTRAINT "FK_42102f1cae46797507d8b070042"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."file_purpose_old" AS ENUM('EMPLOYEE_PHOTO', 'EMPLOYEE_NIC')`,
    );
    await queryRunner.query(
      `ALTER TABLE "stored_files" ALTER COLUMN "purpose" TYPE "public"."file_purpose_old" USING "purpose"::"text"::"public"."file_purpose_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."file_purpose"`);
    await queryRunner.query(`ALTER TYPE "public"."file_purpose_old" RENAME TO "file_purpose"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_client_payments_site"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_client_payments_client"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_client_payments_variation"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_client_payments_stage"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_client_payments_receipt_no"`);
    await queryRunner.query(`DROP TABLE "client_payments"`);
    await queryRunner.query(`DROP TYPE "public"."payment_status"`);
    await queryRunner.query(`DROP TYPE "public"."payment_method"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_site_variations_site"`);
    await queryRunner.query(`DROP TABLE "site_variations"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sites_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sites_location"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sites_supervisor"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_sites_client"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_sites_site_no"`);
    await queryRunner.query(`DROP TABLE "sites"`);
    await queryRunner.query(`DROP TYPE "public"."site_status"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_site_work_types_name"`);
    await queryRunner.query(`DROP TABLE "site_work_types"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_site_payment_stages_site"`);
    await queryRunner.query(`DROP TABLE "site_payment_stages"`);
    await queryRunner.query(`DROP TYPE "public"."stage_basis"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_contract_types_name"`);
    await queryRunner.query(`DROP TABLE "contract_types"`);
    await queryRunner.query(`DROP SEQUENCE "receipt_no_seq"`);
    await queryRunner.query(`DROP SEQUENCE "site_no_seq"`);
  }
}
