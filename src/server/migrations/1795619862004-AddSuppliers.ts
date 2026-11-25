import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSuppliers1795619862004 implements MigrationInterface {
  name = 'AddSuppliers1795619862004';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE SEQUENCE "supplier_no_seq" START 1`);
    await queryRunner.query(`CREATE SEQUENCE "delivery_no_seq" START 1`);
    await queryRunner.query(`CREATE SEQUENCE "supplier_payment_no_seq" START 1`);
    await queryRunner.query(
      `CREATE TABLE "supplier_types" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "name" character varying(60) NOT NULL, "description" character varying(255), "isActive" boolean NOT NULL DEFAULT true, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_2a20dd7dd5a7410dfccf9533e67" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_supplier_types_name" ON "supplier_types"  ("name") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "materials" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "name" character varying(60) NOT NULL, "description" character varying(255), "isActive" boolean NOT NULL DEFAULT true, "sortOrder" integer NOT NULL DEFAULT '0', "unit" character varying(12) NOT NULL, CONSTRAINT "PK_2fd1a93ecb222a28bef28663fa0" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_materials_name" ON "materials"  ("name") WHERE "deletedAt" IS NULL`,
    );
    await queryRunner.query(
      `CREATE TABLE "supplier_phones" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "supplierId" uuid NOT NULL, "number" character varying(20) NOT NULL, "label" "public"."phone_label" NOT NULL, "isPrimary" boolean NOT NULL DEFAULT false, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_abeeb7c429f4bca3d2b6a6bd488" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_phones_supplier" ON "supplier_phones"  ("supplierId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_phones_number" ON "supplier_phones"  ("number") `,
    );
    await queryRunner.query(`CREATE TYPE "public"."supplier_status" AS ENUM('ACTIVE', 'INACTIVE')`);
    await queryRunner.query(
      `CREATE TABLE "suppliers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "supplierNo" character varying(20) NOT NULL, "name" character varying(150) NOT NULL, "typeId" uuid NOT NULL, "ownerName" character varying(150) NOT NULL, "addressLine" character varying(255), "city" character varying(80) NOT NULL, "district" character varying(40) NOT NULL, "province" character varying(40) NOT NULL, "bankName" character varying(80), "bankBranch" character varying(80), "bankAccountName" character varying(150), "bankAccountNo" character varying(40), "status" "public"."supplier_status" NOT NULL DEFAULT 'ACTIVE', "notes" text, CONSTRAINT "PK_b70ac51766a9e3144f778cfe81e" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_suppliers_no" ON "suppliers"  ("supplierNo") `,
    );
    await queryRunner.query(`CREATE INDEX "IDX_suppliers_name" ON "suppliers"  ("name") `);
    await queryRunner.query(
      `CREATE INDEX "IDX_suppliers_location" ON "suppliers"  ("province", "district", "city") `,
    );
    await queryRunner.query(
      `CREATE TABLE "supplier_drivers" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "supplierId" uuid NOT NULL, "name" character varying(120) NOT NULL, "phone" character varying(20), "vehicleNo" character varying(20), "notes" character varying(300), "isActive" boolean NOT NULL DEFAULT true, CONSTRAINT "PK_ee06f024af1d2f68deedc67bc7f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_drivers_supplier" ON "supplier_drivers"  ("supplierId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "delivery_items" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "deliveryId" uuid NOT NULL, "materialId" uuid NOT NULL, "quantity" numeric(12,3) NOT NULL, "unit" character varying(12) NOT NULL, "unitPrice" numeric(12,2) NOT NULL, "amount" numeric(14,2) NOT NULL, "sortOrder" integer NOT NULL DEFAULT '0', CONSTRAINT "CHK_delivery_items_values" CHECK ("quantity" > 0 AND "unitPrice" >= 0 AND "amount" >= 0), CONSTRAINT "PK_421035bb04c4c87c2b220e5fa8b" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_delivery_items_delivery" ON "delivery_items"  ("deliveryId") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_delivery_items_material" ON "delivery_items"  ("materialId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "deliveries" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "deliveryNo" character varying(20) NOT NULL, "supplierId" uuid NOT NULL, "siteId" uuid NOT NULL, "driverId" uuid, "deliveryDate" date NOT NULL, "billNo" character varying(40), "billFileId" uuid, "itemsTotal" numeric(14,2) NOT NULL, "transportCharge" numeric(14,2) NOT NULL DEFAULT '0', "total" numeric(14,2) NOT NULL, "notes" character varying(300), "status" "public"."payment_status" NOT NULL DEFAULT 'RECORDED', "voidedAt" TIMESTAMP WITH TIME ZONE, "voidedByName" character varying(150), "voidReason" character varying(300), CONSTRAINT "CHK_deliveries_amounts" CHECK ("itemsTotal" >= 0 AND "transportCharge" >= 0 AND "total" = "itemsTotal" + "transportCharge" AND "total" > 0), CONSTRAINT "PK_a6ef225c5c5f0974e503bfb731f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_deliveries_no" ON "deliveries"  ("deliveryNo") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_deliveries_site" ON "deliveries"  ("siteId", "deliveryDate") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_deliveries_supplier" ON "deliveries"  ("supplierId", "deliveryDate") `,
    );
    await queryRunner.query(
      `CREATE TABLE "supplier_payment_allocations" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "paymentId" uuid NOT NULL, "deliveryId" uuid NOT NULL, "amount" numeric(14,2) NOT NULL, CONSTRAINT "CHK_supplier_payment_allocations_amount" CHECK ("amount" > 0), CONSTRAINT "PK_6b8f3bbd46a51d5f53fa7df22ab" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_payment_allocations_delivery" ON "supplier_payment_allocations"  ("deliveryId") `,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_supplier_payment_allocations" ON "supplier_payment_allocations"  ("paymentId", "deliveryId") `,
    );
    await queryRunner.query(
      `CREATE TABLE "supplier_payments" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "createdBy" uuid, "updatedBy" uuid, "deletedAt" TIMESTAMP WITH TIME ZONE, "paymentNo" character varying(20) NOT NULL, "supplierId" uuid NOT NULL, "paymentDate" date NOT NULL, "amount" numeric(14,2) NOT NULL, "method" "public"."payment_method" NOT NULL, "referenceNo" character varying(60), "notes" character varying(300), "status" "public"."payment_status" NOT NULL DEFAULT 'RECORDED', "voidedAt" TIMESTAMP WITH TIME ZONE, "voidedByName" character varying(150), "voidReason" character varying(300), CONSTRAINT "CHK_supplier_payments_amount" CHECK ("amount" > 0), CONSTRAINT "PK_76e86f3194494faf999c652dbf9" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_supplier_payments_no" ON "supplier_payments"  ("paymentNo") `,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_supplier_payments_supplier" ON "supplier_payments"  ("supplierId", "paymentDate") `,
    );
    await queryRunner.query(`ALTER TYPE "public"."file_purpose" ADD VALUE 'SUPPLIER_BILL'`);
    await queryRunner.query(
      `ALTER TABLE "supplier_phones" ADD CONSTRAINT "FK_f97f5c9c591ce47b021f6122b53" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "suppliers" ADD CONSTRAINT "FK_fe9f2a92872350c4ed56ea99a9d" FOREIGN KEY ("typeId") REFERENCES "supplier_types"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_drivers" ADD CONSTRAINT "FK_2783918a399a80f9c7a87832bf9" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "delivery_items" ADD CONSTRAINT "FK_4845b84a0d11189126bf69bbea2" FOREIGN KEY ("deliveryId") REFERENCES "deliveries"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "delivery_items" ADD CONSTRAINT "FK_3e847c8903d325de6e617281bbc" FOREIGN KEY ("materialId") REFERENCES "materials"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "deliveries" ADD CONSTRAINT "FK_84bc7011a51e2aca74f94bd4878" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "deliveries" ADD CONSTRAINT "FK_f88547fade78def10a1e5db6f25" FOREIGN KEY ("siteId") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "deliveries" ADD CONSTRAINT "FK_a6cc84e1c957ed2d25bd7eda4ba" FOREIGN KEY ("driverId") REFERENCES "supplier_drivers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" ADD CONSTRAINT "FK_31e8aaad11562c1e6c0e02b2323" FOREIGN KEY ("paymentId") REFERENCES "supplier_payments"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" ADD CONSTRAINT "FK_b2af679d85bacabc5563c0b2361" FOREIGN KEY ("deliveryId") REFERENCES "deliveries"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payments" ADD CONSTRAINT "FK_a9606c250851fd546b0669925a4" FOREIGN KEY ("supplierId") REFERENCES "suppliers"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "supplier_payments" DROP CONSTRAINT "FK_a9606c250851fd546b0669925a4"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" DROP CONSTRAINT "FK_b2af679d85bacabc5563c0b2361"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_payment_allocations" DROP CONSTRAINT "FK_31e8aaad11562c1e6c0e02b2323"`,
    );
    await queryRunner.query(
      `ALTER TABLE "deliveries" DROP CONSTRAINT "FK_a6cc84e1c957ed2d25bd7eda4ba"`,
    );
    await queryRunner.query(
      `ALTER TABLE "deliveries" DROP CONSTRAINT "FK_f88547fade78def10a1e5db6f25"`,
    );
    await queryRunner.query(
      `ALTER TABLE "deliveries" DROP CONSTRAINT "FK_84bc7011a51e2aca74f94bd4878"`,
    );
    await queryRunner.query(
      `ALTER TABLE "delivery_items" DROP CONSTRAINT "FK_3e847c8903d325de6e617281bbc"`,
    );
    await queryRunner.query(
      `ALTER TABLE "delivery_items" DROP CONSTRAINT "FK_4845b84a0d11189126bf69bbea2"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_drivers" DROP CONSTRAINT "FK_2783918a399a80f9c7a87832bf9"`,
    );
    await queryRunner.query(
      `ALTER TABLE "suppliers" DROP CONSTRAINT "FK_fe9f2a92872350c4ed56ea99a9d"`,
    );
    await queryRunner.query(
      `ALTER TABLE "supplier_phones" DROP CONSTRAINT "FK_f97f5c9c591ce47b021f6122b53"`,
    );
    await queryRunner.query(
      `CREATE TYPE "public"."file_purpose_old" AS ENUM('EMPLOYEE_PHOTO', 'EMPLOYEE_NIC', 'SITE_PHOTO', 'PAYMENT_SLIP', 'MACHINE_PHOTO', 'MAINTENANCE_BILL')`,
    );
    await queryRunner.query(
      `ALTER TABLE "stored_files" ALTER COLUMN "purpose" TYPE "public"."file_purpose_old" USING "purpose"::"text"::"public"."file_purpose_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."file_purpose"`);
    await queryRunner.query(`ALTER TYPE "public"."file_purpose_old" RENAME TO "file_purpose"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_supplier_payments_supplier"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_supplier_payments_no"`);
    await queryRunner.query(`DROP TABLE "supplier_payments"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_supplier_payment_allocations"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_supplier_payment_allocations_delivery"`);
    await queryRunner.query(`DROP TABLE "supplier_payment_allocations"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_deliveries_supplier"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_deliveries_site"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_deliveries_no"`);
    await queryRunner.query(`DROP TABLE "deliveries"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_delivery_items_material"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_delivery_items_delivery"`);
    await queryRunner.query(`DROP TABLE "delivery_items"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_supplier_drivers_supplier"`);
    await queryRunner.query(`DROP TABLE "supplier_drivers"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_suppliers_location"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_suppliers_name"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_suppliers_no"`);
    await queryRunner.query(`DROP TABLE "suppliers"`);
    await queryRunner.query(`DROP TYPE "public"."supplier_status"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_supplier_phones_number"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_supplier_phones_supplier"`);
    await queryRunner.query(`DROP TABLE "supplier_phones"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_materials_name"`);
    await queryRunner.query(`DROP TABLE "materials"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_supplier_types_name"`);
    await queryRunner.query(`DROP TABLE "supplier_types"`);
    await queryRunner.query(`DROP SEQUENCE "supplier_payment_no_seq"`);
    await queryRunner.query(`DROP SEQUENCE "delivery_no_seq"`);
    await queryRunner.query(`DROP SEQUENCE "supplier_no_seq"`);
  }
}
