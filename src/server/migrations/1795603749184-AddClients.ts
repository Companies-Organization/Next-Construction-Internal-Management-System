import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddClients1795603749184 implements MigrationInterface {
  name = 'AddClients1795603749184';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // CLI-0001… numbers: never reused, safe under concurrent inserts.
    await queryRunner.query(`CREATE SEQUENCE "client_no_seq" START 1`);
    await queryRunner.query(`CREATE TYPE "public"."client_type" AS ENUM('INDIVIDUAL', 'COMPANY')`);
    await queryRunner.query(`CREATE TYPE "public"."client_origin" AS ENUM('LOCAL', 'FOREIGN')`);
    await queryRunner.query(`CREATE TYPE "public"."client_status" AS ENUM('ACTIVE', 'INACTIVE')`);
    await queryRunner.query(
      `CREATE TABLE "clients" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "clientNo" character varying(20) NOT NULL, "clientType" "public"."client_type" NOT NULL, "companyName" character varying(150), "businessRegNo" character varying(40), "firstName" character varying(80) NOT NULL, "lastName" character varying(80) NOT NULL, "contactDesignation" character varying(80), "origin" "public"."client_origin" NOT NULL, "countryCode" character(2) NOT NULL, "nic" character varying(12), "passportNo" character varying(20), "emails" character varying array NOT NULL DEFAULT '{}', "addressLine" character varying(255) NOT NULL, "city" character varying(80), "district" character varying(40), "province" character varying(40), "status" "public"."client_status" NOT NULL DEFAULT 'ACTIVE', "notes" text, CONSTRAINT "PK_f1ab7cf3a5714dbc6bb4e1c28a4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_clients_client_no" ON "clients"  ("clientNo") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_clients_nic" ON "clients"  ("nic") WHERE "nic" IS NOT NULL AND "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_clients_passport" ON "clients"  ("countryCode", "passportNo") WHERE "passportNo" IS NOT NULL AND "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_clients_location" ON "clients"  ("countryCode", "province", "district", "city") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_clients_status" ON "clients"  ("status") `);
    await queryRunner.query(
      `CREATE TABLE "client_phones" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "clientId" uuid NOT NULL, "number" character varying(20) NOT NULL, "label" "public"."phone_label" NOT NULL, "isPrimary" boolean NOT NULL DEFAULT false, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_3181b355647814ff8cd8ad7728f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_client_phones_client" ON "client_phones"  ("clientId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_client_phones_number" ON "client_phones"  ("number") `,
    );
    await queryRunner.query(
      `ALTER TABLE "client_phones" ADD CONSTRAINT "FK_a5ca84a0145ad81c6d07a45aba8" FOREIGN KEY ("clientId") REFERENCES "clients"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "client_phones" DROP CONSTRAINT "FK_a5ca84a0145ad81c6d07a45aba8"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_client_phones_number"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_client_phones_client"`);
    await queryRunner.query(`DROP TABLE "client_phones"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_clients_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_clients_location"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_clients_passport"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_clients_nic"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_clients_client_no"`);
    await queryRunner.query(`DROP TABLE "clients"`);
    await queryRunner.query(`DROP TYPE "public"."client_status"`);
    await queryRunner.query(`DROP TYPE "public"."client_origin"`);
    await queryRunner.query(`DROP TYPE "public"."client_type"`);
    await queryRunner.query(`DROP SEQUENCE "client_no_seq"`);
  }
}
