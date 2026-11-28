import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddClientPortal1795846150676 implements MigrationInterface {
  name = 'AddClientPortal1795846150676';

  // Needs the CLIENT role, added (and committed) by the migration before this one: a new enum
  // value cannot be used in the transaction that adds it.
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."payment_request_status" AS ENUM('SUBMITTED', 'APPROVED', 'REJECTED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "client_payment_requests" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "siteId" uuid NOT NULL, "clientId" uuid NOT NULL, "stageId" uuid, "variationId" uuid, "amount" numeric(14,2) NOT NULL, "paymentDate" date NOT NULL, "method" "public"."payment_method" NOT NULL, "referenceNo" character varying(60), "chequeNo" character varying(30), "chequeBank" character varying(80), "chequeDate" date, "note" character varying(500), "slipFileId" uuid NOT NULL, "status" "public"."payment_request_status" NOT NULL DEFAULT 'SUBMITTED', "reviewedAt" TIMESTAMP WITH TIME ZONE, "reviewedBy" uuid, "reviewedByName" character varying(150), "rejectReason" character varying(300), "paymentId" uuid, CONSTRAINT "CHK_payment_requests_cheque" CHECK ("method" <> 'CHEQUE' OR ("chequeNo" IS NOT NULL AND "chequeBank" IS NOT NULL AND "chequeDate" IS NOT NULL)), CONSTRAINT "CHK_payment_requests_rejected" CHECK ("status" <> 'REJECTED' OR ("rejectReason" IS NOT NULL AND "reviewedAt" IS NOT NULL)), CONSTRAINT "CHK_payment_requests_approved" CHECK (("status" = 'APPROVED') = ("paymentId" IS NOT NULL)), CONSTRAINT "CHK_payment_requests_target" CHECK ("stageId" IS NULL OR "variationId" IS NULL), CONSTRAINT "CHK_payment_requests_amount" CHECK ("amount" > 0), CONSTRAINT "PK_e7b42b6d2b46195d237b76dfe76" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_payment_requests_slip" ON "client_payment_requests"  ("slipFileId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_payment_requests_payment" ON "client_payment_requests"  ("paymentId") WHERE "paymentId" IS NOT NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_payment_requests_client" ON "client_payment_requests"  ("clientId", "status") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_payment_requests_site" ON "client_payment_requests"  ("siteId", "status") `,
    );
    await queryRunner.query(`ALTER TABLE "users" ADD "clientId" uuid`);
    await queryRunner.query(`CREATE INDEX "IDX_users_client" ON "users"  ("clientId") `);
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "CHK_users_client" CHECK (("role" = 'CLIENT') = ("clientId" IS NOT NULL))`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ADD CONSTRAINT "FK_6c3a73bbc9d8a8082816adc870e" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payment_requests" ADD CONSTRAINT "FK_1929fe579f7e12b5bbdb370d220" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payment_requests" ADD CONSTRAINT "FK_00ebb21d2332e5682a727b1c35e" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payment_requests" ADD CONSTRAINT "FK_fb0f120dfb3261cb323337b4356" FOREIGN KEY ("stageId") REFERENCES "site_payment_stages"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payment_requests" ADD CONSTRAINT "FK_7a537d6c44d7d60ad523972566a" FOREIGN KEY ("variationId") REFERENCES "site_variations"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payment_requests" ADD CONSTRAINT "FK_0d70c6f5f7dacb7fa4c8ab6b4e4" FOREIGN KEY ("paymentId") REFERENCES "client_payments"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "client_payment_requests" DROP CONSTRAINT "FK_0d70c6f5f7dacb7fa4c8ab6b4e4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payment_requests" DROP CONSTRAINT "FK_7a537d6c44d7d60ad523972566a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payment_requests" DROP CONSTRAINT "FK_fb0f120dfb3261cb323337b4356"`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payment_requests" DROP CONSTRAINT "FK_00ebb21d2332e5682a727b1c35e"`,
    );
    await queryRunner.query(
      `ALTER TABLE "client_payment_requests" DROP CONSTRAINT "FK_1929fe579f7e12b5bbdb370d220"`,
    );
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "FK_6c3a73bbc9d8a8082816adc870e"`);
    await queryRunner.query(`ALTER TABLE "users" DROP CONSTRAINT "CHK_users_client"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_users_client"`);
    await queryRunner.query(`ALTER TABLE "users" DROP COLUMN "clientId"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_payment_requests_site"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_payment_requests_client"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_payment_requests_payment"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_payment_requests_slip"`);
    await queryRunner.query(`DROP TABLE "client_payment_requests"`);
    await queryRunner.query(`DROP TYPE "public"."payment_request_status"`);
  }
}
