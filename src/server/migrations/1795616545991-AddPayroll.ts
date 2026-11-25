import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddPayroll1795616545991 implements MigrationInterface {
  name = 'AddPayroll1795616545991';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SEQUENCE "pay_run_no_seq" START 1`);
    await queryRunner.query(`CREATE SEQUENCE "wage_payment_no_seq" START 1`);
    await queryRunner.query(`CREATE SEQUENCE "advance_no_seq" START 1`);
    await queryRunner.query(
      `CREATE TABLE "employee_advances" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "advanceNo" character varying(20) NOT NULL, "employeeId" uuid NOT NULL, "date" date NOT NULL, "amount" numeric(14,2) NOT NULL, "method" "public"."payment_method" NOT NULL, "referenceNo" character varying(60), "notes" character varying(300), "status" "public"."payment_status" NOT NULL DEFAULT 'RECORDED', "voidedAt" TIMESTAMP WITH TIME ZONE, "voidedByName" character varying(150), "voidReason" character varying(300), CONSTRAINT "CHK_employee_advances_amount" CHECK ("amount" > 0), CONSTRAINT "PK_67088453c94606fff3f287671a2" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_employee_advances_no" ON "employee_advances"  ("advanceNo") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_employee_advances_employee" ON "employee_advances"  ("employeeId", "date") `,
    );
    await queryRunner.query(`CREATE TYPE "public"."pay_run_status" AS ENUM('ACTIVE', 'CANCELLED')`);
    await queryRunner.query(
      `CREATE TABLE "pay_runs" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "payRunNo" character varying(20) NOT NULL, "periodFrom" date NOT NULL, "periodTo" date NOT NULL, "status" "public"."pay_run_status" NOT NULL DEFAULT 'ACTIVE', "notes" character varying(300), "cancelledAt" TIMESTAMP WITH TIME ZONE, "cancelledByName" character varying(150), "cancelReason" character varying(300), CONSTRAINT "CHK_pay_runs_period" CHECK ("periodTo" >= "periodFrom"), CONSTRAINT "PK_bbc20ac26fb7af4af107955b3dd" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE UNIQUE INDEX "UQ_pay_runs_no" ON "pay_runs"  ("payRunNo") `);
    await queryRunner.query(
      `CREATE INDEX "IDX_pay_runs_period" ON "pay_runs"  ("periodFrom", "periodTo") `,
    );
    await queryRunner.query(
      `CREATE TABLE "pay_run_lines" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "payRunId" uuid NOT NULL, "employeeId" uuid NOT NULL, "periodFrom" date NOT NULL, "periodTo" date NOT NULL, "cancelled" boolean NOT NULL DEFAULT false, "employmentType" "public"."employment_type" NOT NULL, "payRate" numeric(12,2) NOT NULL, "otRate" numeric(12,2) NOT NULL, "paidDays" numeric(6,2) NOT NULL, "workedMinutes" integer NOT NULL, "otMinutes" integer NOT NULL, "basicPay" numeric(14,2) NOT NULL, "otPay" numeric(14,2) NOT NULL, "grossPay" numeric(14,2) NOT NULL, "advanceDeduction" numeric(14,2) NOT NULL, "netPay" numeric(14,2) NOT NULL, CONSTRAINT "CHK_pay_run_lines_amounts" CHECK ("grossPay" >= 0 AND "advanceDeduction" >= 0 AND "advanceDeduction" <= "grossPay" AND "netPay" = "grossPay" - "advanceDeduction"), CONSTRAINT "EXCL_pay_run_lines_no_overlap" EXCLUDE USING gist ("employeeId" WITH =, daterange("periodFrom", "periodTo", '[]') WITH &&) WHERE ("cancelled" = false AND "deletedAt" IS NULL), CONSTRAINT "PK_b400f3c2cc2accf3f416671eef5" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_pay_run_lines_employee" ON "pay_run_lines"  ("employeeId", "periodFrom") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_pay_run_lines_run_employee" ON "pay_run_lines"  ("payRunId", "employeeId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "pay_run_line_sites" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "lineId" uuid NOT NULL, "siteId" uuid NOT NULL, "paidDays" numeric(6,2) NOT NULL, "workedMinutes" integer NOT NULL, "otMinutes" integer NOT NULL, "basicPay" numeric(14,2) NOT NULL, "otPay" numeric(14,2) NOT NULL, "amount" numeric(14,2) NOT NULL, CONSTRAINT "PK_2a4189bdca861371b117594779e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_pay_run_line_sites_site" ON "pay_run_line_sites"  ("siteId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_pay_run_line_sites_line_site" ON "pay_run_line_sites"  ("lineId", "siteId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "wage_payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "paymentNo" character varying(20) NOT NULL, "lineId" uuid NOT NULL, "payRunId" uuid NOT NULL, "employeeId" uuid NOT NULL, "paymentDate" date NOT NULL, "amount" numeric(14,2) NOT NULL, "method" "public"."payment_method" NOT NULL, "referenceNo" character varying(60), "notes" character varying(300), "status" "public"."payment_status" NOT NULL DEFAULT 'RECORDED', "voidedAt" TIMESTAMP WITH TIME ZONE, "voidedByName" character varying(150), "voidReason" character varying(300), CONSTRAINT "CHK_wage_payments_amount" CHECK ("amount" > 0), CONSTRAINT "PK_c64f0b8bf215c8a31476e452592" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_wage_payments_no" ON "wage_payments"  ("paymentNo") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_wage_payments_run" ON "wage_payments"  ("payRunId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_wage_payments_employee" ON "wage_payments"  ("employeeId", "paymentDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_wage_payments_line" ON "wage_payments"  ("lineId", "status") `,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_advances" ADD CONSTRAINT "FK_4cf0b03607a4ec7b4e0b0a60657" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pay_run_lines" ADD CONSTRAINT "FK_c0543c18a9d0e21f1b9d2777f98" FOREIGN KEY ("payRunId") REFERENCES "pay_runs"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pay_run_lines" ADD CONSTRAINT "FK_7db2b26da0715166aac159bcc9c" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pay_run_line_sites" ADD CONSTRAINT "FK_5cc7f59604f5d6c94c3c676cfec" FOREIGN KEY ("lineId") REFERENCES "pay_run_lines"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "pay_run_line_sites" ADD CONSTRAINT "FK_c0f93a31f27a7a02b030b96f122" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "wage_payments" ADD CONSTRAINT "FK_44ca55027939f985f05d891d58c" FOREIGN KEY ("lineId") REFERENCES "pay_run_lines"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "wage_payments" ADD CONSTRAINT "FK_a233a4a174ebb1de8c558f23f42" FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "wage_payments" DROP CONSTRAINT "FK_a233a4a174ebb1de8c558f23f42"`,
    );
    await queryRunner.query(
      `ALTER TABLE "wage_payments" DROP CONSTRAINT "FK_44ca55027939f985f05d891d58c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pay_run_line_sites" DROP CONSTRAINT "FK_c0f93a31f27a7a02b030b96f122"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pay_run_line_sites" DROP CONSTRAINT "FK_5cc7f59604f5d6c94c3c676cfec"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pay_run_lines" DROP CONSTRAINT "FK_7db2b26da0715166aac159bcc9c"`,
    );
    await queryRunner.query(
      `ALTER TABLE "pay_run_lines" DROP CONSTRAINT "FK_c0543c18a9d0e21f1b9d2777f98"`,
    );
    await queryRunner.query(
      `ALTER TABLE "employee_advances" DROP CONSTRAINT "FK_4cf0b03607a4ec7b4e0b0a60657"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_wage_payments_line"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_wage_payments_employee"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_wage_payments_run"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_wage_payments_no"`);
    await queryRunner.query(`DROP TABLE "wage_payments"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_pay_run_line_sites_line_site"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_pay_run_line_sites_site"`);
    await queryRunner.query(`DROP TABLE "pay_run_line_sites"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_pay_run_lines_run_employee"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_pay_run_lines_employee"`);
    await queryRunner.query(`DROP TABLE "pay_run_lines"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_pay_runs_period"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_pay_runs_no"`);
    await queryRunner.query(`DROP TABLE "pay_runs"`);
    await queryRunner.query(`DROP TYPE "public"."pay_run_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_employee_advances_employee"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_employee_advances_no"`);
    await queryRunner.query(`DROP TABLE "employee_advances"`);
    await queryRunner.query(`DROP SEQUENCE "advance_no_seq"`);
    await queryRunner.query(`DROP SEQUENCE "wage_payment_no_seq"`);
    await queryRunner.query(`DROP SEQUENCE "pay_run_no_seq"`);
  }
}
