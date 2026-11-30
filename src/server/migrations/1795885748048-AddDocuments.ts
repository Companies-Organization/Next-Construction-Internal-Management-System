import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDocuments1795885748048 implements MigrationInterface {
  name = 'AddDocuments1795885748048';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "company_profile" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "singleton" boolean NOT NULL DEFAULT true, "name" character varying(150) NOT NULL, "addressLine" character varying(300), "phones" character varying array NOT NULL DEFAULT '{}', "email" character varying(150), "website" character varying(150), "vatNo" character varying(40), "bankDetails" text, "defaultTerms" text, "footer" character varying(300), "logoFileId" uuid, CONSTRAINT "CHK_company_profile_singleton" CHECK ("singleton" = true), CONSTRAINT "PK_058d1cfee40e5e53412ed7484b3" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_company_profile_singleton" ON "company_profile"  ("singleton") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."document_type" AS ENUM('PROPOSAL', 'QUOTATION', 'INVOICE')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."document_status" AS ENUM('DRAFT', 'ISSUED', 'SUPERSEDED', 'VOIDED')`,
    );
    await queryRunner.query(
      `CREATE TABLE "documents" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "type" "public"."document_type" NOT NULL, "status" "public"."document_status" NOT NULL DEFAULT 'DRAFT', "number" character varying(20), "revision" integer NOT NULL DEFAULT '1', "clientId" uuid, "siteId" uuid, "toBlock" text NOT NULL, "title" character varying(150) NOT NULL, "issueDate" date, "validUntil" date, "dueDate" date, "scope" text, "subtotal" numeric(14,2) NOT NULL DEFAULT '0', "discount" numeric(14,2) NOT NULL DEFAULT '0', "vatPercent" numeric(5,2), "vatAmount" numeric(14,2) NOT NULL DEFAULT '0', "total" numeric(14,2) NOT NULL DEFAULT '0', "notes" text, "terms" text, "sourceDocumentId" uuid, "previousRevisionId" uuid, "letterhead" jsonb, "logoFileId" uuid, "issuedAt" TIMESTAMP WITH TIME ZONE, "issuedBy" uuid, "issuedByName" character varying(150), "voidedAt" TIMESTAMP WITH TIME ZONE, "voidedByName" character varying(150), "voidReason" character varying(300), CONSTRAINT "CHK_documents_void" CHECK (("status" = 'VOIDED') = ("voidedAt" IS NOT NULL) AND ("status" <> 'VOIDED' OR "voidReason" IS NOT NULL)), CONSTRAINT "CHK_documents_issued" CHECK ("status" = 'DRAFT' OR ("issuedAt" IS NOT NULL AND "issueDate" IS NOT NULL AND "number" IS NOT NULL)), CONSTRAINT "CHK_documents_number" CHECK ("number" IS NOT NULL OR ("status" = 'DRAFT' AND "revision" = 1)), CONSTRAINT "CHK_documents_revision" CHECK ("revision" >= 1), CONSTRAINT "CHK_documents_vat" CHECK ("vatPercent" IS NULL OR "vatPercent" BETWEEN 0 AND 100), CONSTRAINT "CHK_documents_money" CHECK ("subtotal" >= 0 AND "discount" >= 0 AND "vatAmount" >= 0 AND "total" >= 0 AND "discount" <= "subtotal"), CONSTRAINT "PK_ac51aa5181ee2036f5ca482857c" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_documents_site" ON "documents"  ("siteId") `);
    await queryRunner.query(`CREATE INDEX "IDX_documents_client" ON "documents"  ("clientId") `);
    await queryRunner.query(
      `CREATE INDEX "IDX_documents_status_type" ON "documents"  ("status", "type") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_documents_source" ON "documents"  ("sourceDocumentId") WHERE "sourceDocumentId" IS NOT NULL AND "previousRevisionId" IS NULL AND "status" IN ('DRAFT', 'ISSUED') AND "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_documents_open_revision" ON "documents"  ("type", "number") WHERE "status" = 'DRAFT' AND "number" IS NOT NULL AND "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_documents_one_issued" ON "documents"  ("type", "number") WHERE "status" = 'ISSUED'`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_documents_number_rev" ON "documents"  ("type", "number", "revision") WHERE "number" IS NOT NULL AND "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "document_lines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "documentId" uuid NOT NULL, "position" integer NOT NULL, "description" character varying(500) NOT NULL, "quantity" numeric(12,3) NOT NULL, "unit" character varying(20), "rate" numeric(14,2) NOT NULL, "amount" numeric(14,2) NOT NULL, CONSTRAINT "CHK_document_lines_values" CHECK ("quantity" > 0 AND "rate" >= 0 AND "amount" >= 0), CONSTRAINT "PK_3f9692db21994098cef719fb534" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_document_lines_position" ON "document_lines"  ("documentId", "position") `,
    );
    await queryRunner.query(`ALTER TYPE "public"."file_purpose" ADD VALUE 'LETTERHEAD_LOGO'`);
    await queryRunner.query(`CREATE SEQUENCE "proposal_no_seq" START 1`);
    await queryRunner.query(`CREATE SEQUENCE "quotation_no_seq" START 1`);
    await queryRunner.query(`CREATE SEQUENCE "invoice_no_seq" START 1`);
    await queryRunner.query(
      `ALTER TABLE "company_profile" ADD CONSTRAINT "FK_6951f4ac4d5ce115caac6e0d12f" FOREIGN KEY ("logoFileId") REFERENCES "stored_files"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ADD CONSTRAINT "FK_d25850a33704227e018444f4e16" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ADD CONSTRAINT "FK_3ef5cd59afa019c85b5dbf33d9a" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ADD CONSTRAINT "FK_51679428c9265098858c09ea967" FOREIGN KEY ("sourceDocumentId") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ADD CONSTRAINT "FK_fad96dc5c836e4a2c2fe3cce292" FOREIGN KEY ("previousRevisionId") REFERENCES "documents"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" ADD CONSTRAINT "FK_0c1c791df506e854e01a8e8eb96" FOREIGN KEY ("logoFileId") REFERENCES "stored_files"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "document_lines" ADD CONSTRAINT "FK_b85aed42e645fa70128f52b9547" FOREIGN KEY ("documentId") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "document_lines" DROP CONSTRAINT "FK_b85aed42e645fa70128f52b9547"`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" DROP CONSTRAINT "FK_0c1c791df506e854e01a8e8eb96"`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" DROP CONSTRAINT "FK_fad96dc5c836e4a2c2fe3cce292"`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" DROP CONSTRAINT "FK_51679428c9265098858c09ea967"`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" DROP CONSTRAINT "FK_3ef5cd59afa019c85b5dbf33d9a"`,
    );
    await queryRunner.query(
      `ALTER TABLE "documents" DROP CONSTRAINT "FK_d25850a33704227e018444f4e16"`,
    );
    await queryRunner.query(
      `ALTER TABLE "company_profile" DROP CONSTRAINT "FK_6951f4ac4d5ce115caac6e0d12f"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."file_purpose_old" AS ENUM('EMPLOYEE_PHOTO', 'EMPLOYEE_NIC', 'SITE_PHOTO', 'PAYMENT_SLIP', 'MACHINE_PHOTO', 'MAINTENANCE_BILL', 'SUPPLIER_BILL', 'PROGRESS_PHOTO')`,
    );
    await queryRunner.query(
      `ALTER TABLE "stored_files" ALTER COLUMN "purpose" TYPE "public"."file_purpose_old" USING "purpose"::"text"::"public"."file_purpose_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."file_purpose"`);
    await queryRunner.query(`ALTER TYPE "public"."file_purpose_old" RENAME TO "file_purpose"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_document_lines_position"`);
    await queryRunner.query(`DROP TABLE "document_lines"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_documents_number_rev"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_documents_one_issued"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_documents_open_revision"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_documents_source"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_documents_status_type"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_documents_client"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_documents_site"`);
    await queryRunner.query(`DROP TABLE "documents"`);
    await queryRunner.query(`DROP TYPE "public"."document_status"`);
    await queryRunner.query(`DROP TYPE "public"."document_type"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_company_profile_singleton"`);
    await queryRunner.query(`DROP TABLE "company_profile"`);
    await queryRunner.query(`DROP SEQUENCE "invoice_no_seq"`);
    await queryRunner.query(`DROP SEQUENCE "quotation_no_seq"`);
    await queryRunner.query(`DROP SEQUENCE "proposal_no_seq"`);
  }
}
