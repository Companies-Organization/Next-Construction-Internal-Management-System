import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSiteExpenses1796091878705 implements MigrationInterface {
  name = 'AddSiteExpenses1796091878705';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SEQUENCE "site_expense_no_seq" START 1`);
    await queryRunner.query(
      `CREATE TABLE "expense_types" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "name" character varying(60) NOT NULL, "description" character varying(255), "isActive" boolean NOT NULL DEFAULT true, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_84c519d5ded69fbf55ab41910df" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_expense_types_name" ON "expense_types"  ("name") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "site_expenses" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "expenseNo" character varying(20) NOT NULL, "siteId" uuid NOT NULL, "typeId" uuid NOT NULL, "date" date NOT NULL, "amount" numeric(14,2) NOT NULL, "method" "public"."payment_method" NOT NULL, "referenceNo" character varying(60), "notes" character varying(300), "billFileId" uuid, "status" "public"."payment_status" NOT NULL DEFAULT 'RECORDED', "voidedAt" TIMESTAMP WITH TIME ZONE, "voidedByName" character varying(150), "voidReason" character varying(300), CONSTRAINT "CHK_site_expenses_amount" CHECK ("amount" > 0), CONSTRAINT "PK_dc23e3f660799bc3ef963ea948e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_site_expenses_no" ON "site_expenses"  ("expenseNo") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_site_expenses_status" ON "site_expenses"  ("status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_site_expenses_type" ON "site_expenses"  ("typeId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_site_expenses_site" ON "site_expenses"  ("siteId", "date") `,
    );
    await queryRunner.query(`ALTER TYPE "public"."file_purpose" ADD VALUE 'EXPENSE_BILL'`);
    await queryRunner.query(
      `ALTER TABLE "site_expenses" ADD CONSTRAINT "FK_42adca9c9780966eb4f614c25f7" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_expenses" ADD CONSTRAINT "FK_9ec0740b20403747ba3f0cf5cf6" FOREIGN KEY ("typeId") REFERENCES "expense_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    // The starting expense types (the owner edits the list in Master data). A same-name type is kept.
    await queryRunner.query(
      `INSERT INTO "expense_types" ("name", "sortOrder")
       SELECT v.name, v.ord
         FROM (VALUES ('Fuel', 1), ('Electricity & water', 2), ('Food & tea', 3), ('Permits & fees', 4),
                      ('Transport (other)', 5), ('Tools & small items', 6), ('Other', 7)) AS v(name, ord)
        WHERE NOT EXISTS (SELECT 1 FROM "expense_types" t
                           WHERE lower(t."name") = lower(v.name) AND t."deletedAt" IS NULL)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    // Drops every site expense and expense type: only the owner runs this, after a backup.
    // The file_purpose swap below fails while a stored file has the purpose EXPENSE_BILL.
    await queryRunner.query(
      `ALTER TABLE "site_expenses" DROP CONSTRAINT "FK_9ec0740b20403747ba3f0cf5cf6"`,
    );
    await queryRunner.query(
      `ALTER TABLE "site_expenses" DROP CONSTRAINT "FK_42adca9c9780966eb4f614c25f7"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."file_purpose_old" AS ENUM('EMPLOYEE_PHOTO', 'EMPLOYEE_NIC', 'SITE_PHOTO', 'PAYMENT_SLIP', 'MACHINE_PHOTO', 'MAINTENANCE_BILL', 'SUPPLIER_BILL', 'PROGRESS_PHOTO', 'LETTERHEAD_LOGO')`,
    );
    await queryRunner.query(
      `ALTER TABLE "stored_files" ALTER COLUMN "purpose" TYPE "public"."file_purpose_old" USING "purpose"::"text"::"public"."file_purpose_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."file_purpose"`);
    await queryRunner.query(`ALTER TYPE "public"."file_purpose_old" RENAME TO "file_purpose"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_site_expenses_site"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_site_expenses_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_site_expenses_status"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_site_expenses_no"`);
    await queryRunner.query(`DROP TABLE "site_expenses"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_expense_types_name"`);
    await queryRunner.query(`DROP TABLE "expense_types"`);
    await queryRunner.query(`DROP SEQUENCE "site_expense_no_seq"`);
  }
}
