import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddEmployees1795599572353 implements MigrationInterface {
  name = 'AddEmployees1795599572353';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Business numbers (EMP-0001…) come from a sequence: never reused, safe under concurrent inserts.
    await queryRunner.query(`CREATE SEQUENCE "employee_no_seq" START 1`);
    await queryRunner.query(
      `CREATE TABLE "employee_types" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "name" character varying(60) NOT NULL, "description" character varying(255), "isActive" boolean NOT NULL DEFAULT true, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_bfdd4577957b57ec973469ede78" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_employee_types_name" ON "employee_types"  ("name") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(`CREATE TYPE "public"."gender" AS ENUM('MALE', 'FEMALE')`);
    await queryRunner.query(
      `CREATE TYPE "public"."skill_level" AS ENUM('SKILLED', 'SEMI_SKILLED', 'UNSKILLED')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."employment_type" AS ENUM('DAILY_WAGE', 'MONTHLY', 'CONTRACT')`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."employee_status" AS ENUM('ACTIVE', 'INACTIVE', 'LEFT')`,
    );
    await queryRunner.query(
      `CREATE TABLE "employees" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "employeeNo" character varying(20) NOT NULL, "firstName" character varying(80) NOT NULL, "lastName" character varying(80) NOT NULL, "nameWithInitials" character varying(120), "callingName" character varying(60), "nic" character varying(12) NOT NULL, "dateOfBirth" date NOT NULL, "gender" "public"."gender" NOT NULL, "primaryTypeId" uuid NOT NULL, "skillLevel" "public"."skill_level" NOT NULL, "employmentType" "public"."employment_type" NOT NULL, "payRate" numeric(12,2) NOT NULL, "otHourlyRate" numeric(12,2), "joinDate" date NOT NULL, "leftDate" date, "status" "public"."employee_status" NOT NULL DEFAULT 'ACTIVE', "doNotRehire" boolean NOT NULL DEFAULT false, "doNotRehireReason" character varying(500), "addressLine" character varying(255) NOT NULL, "city" character varying(80) NOT NULL, "district" character varying(40) NOT NULL, "province" character varying(40) NOT NULL, "emergencyContactName" character varying(120), "emergencyContactPhone" character varying(20), "emergencyContactRelationship" character varying(40), "bankName" character varying(80), "bankBranch" character varying(80), "bankAccountNo" character varying(30), "photoFileId" uuid, "nicFrontFileId" uuid, "nicBackFileId" uuid, "notes" text, CONSTRAINT "PK_b9535a98350d5b26e7eb0c26af4" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_employees_employee_no" ON "employees"  ("employeeNo") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_employees_nic" ON "employees"  ("nic") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_employees_primary_type" ON "employees"  ("primaryTypeId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_employees_location" ON "employees"  ("province", "district", "city") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_employees_status" ON "employees"  ("status") `);
    await queryRunner.query(
      `CREATE TYPE "public"."phone_label" AS ENUM('MOBILE', 'HOME', 'WHATSAPP', 'OFFICE', 'OTHER')`,
    );
    await queryRunner.query(
      `CREATE TABLE "employee_phones" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "employeeId" uuid NOT NULL, "number" character varying(20) NOT NULL, "label" "public"."phone_label" NOT NULL, "isPrimary" boolean NOT NULL DEFAULT false, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_4310cfb0460e3c39cd2e72b5461" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_employee_phones_employee" ON "employee_phones"  ("employeeId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_employee_phones_number" ON "employee_phones"  ("number") `,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."file_purpose" AS ENUM('EMPLOYEE_PHOTO', 'EMPLOYEE_NIC')`,
    );
    await queryRunner.query(
      `CREATE TABLE "stored_files" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "storageKey" character varying(120) NOT NULL, "originalName" character varying(200) NOT NULL, "mimeType" character varying(60) NOT NULL, "sizeBytes" integer NOT NULL, "purpose" "public"."file_purpose" NOT NULL, CONSTRAINT "UQ_fe739d7d3e2a703d2e417530859" UNIQUE ("storageKey"), CONSTRAINT "PK_5d5be862bf53851c1794b4adf4e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE TABLE "employee_skills" ("employeeId" uuid NOT NULL, "employeeTypeId" uuid NOT NULL, CONSTRAINT "PK_90ef189516b56524984a1da0d4e" PRIMARY KEY ("employeeId", "employeeTypeId"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_d204ae165a459ee941d7a4cf44" ON "employee_skills"  ("employeeId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_1e0bd2daebfe27243f473f9530" ON "employee_skills"  ("employeeTypeId") `,
    );
    await queryRunner.query(
      `ALTER TABLE "employees" ADD CONSTRAINT "FK_03afb5af9ad5957877160392a18" FOREIGN KEY ("primaryTypeId") REFERENCES "employee_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_phones" ADD CONSTRAINT "FK_af931dc9c785bda870a6601761d" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_skills" ADD CONSTRAINT "FK_d204ae165a459ee941d7a4cf44c" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_skills" ADD CONSTRAINT "FK_1e0bd2daebfe27243f473f9530b" FOREIGN KEY ("employeeTypeId") REFERENCES "employee_types"("id") ON DELETE CASCADE ON UPDATE CASCADE`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "employee_skills" DROP CONSTRAINT "FK_1e0bd2daebfe27243f473f9530b"`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_skills" DROP CONSTRAINT "FK_d204ae165a459ee941d7a4cf44c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_phones" DROP CONSTRAINT "FK_af931dc9c785bda870a6601761d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "employees" DROP CONSTRAINT "FK_03afb5af9ad5957877160392a18"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_1e0bd2daebfe27243f473f9530"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_d204ae165a459ee941d7a4cf44"`);
    await queryRunner.query(`DROP TABLE "employee_skills"`);
    await queryRunner.query(`DROP TABLE "stored_files"`);
    await queryRunner.query(`DROP TYPE "public"."file_purpose"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_employee_phones_number"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_employee_phones_employee"`);
    await queryRunner.query(`DROP TABLE "employee_phones"`);
    await queryRunner.query(`DROP TYPE "public"."phone_label"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_employees_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_employees_location"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_employees_primary_type"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_employees_nic"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_employees_employee_no"`);
    await queryRunner.query(`DROP TABLE "employees"`);
    await queryRunner.query(`DROP TYPE "public"."employee_status"`);
    await queryRunner.query(`DROP TYPE "public"."employment_type"`);
    await queryRunner.query(`DROP TYPE "public"."skill_level"`);
    await queryRunner.query(`DROP TYPE "public"."gender"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_employee_types_name"`);
    await queryRunner.query(`DROP TABLE "employee_types"`);
    await queryRunner.query(`DROP SEQUENCE "employee_no_seq"`);
  }
}
