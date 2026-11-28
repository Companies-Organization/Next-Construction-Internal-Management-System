import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds the CLIENT role (portal users). A new enum value cannot be used in the transaction that
 * adds it, so this is its own migration: it must be committed before AddClientPortal runs
 * (`scripts/migrate.ts` runs each migration in its own transaction).
 */
export class AddClientRole1795846150675 implements MigrationInterface {
  name = 'AddClientRole1795846150675';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TYPE "public"."user_role" ADD VALUE IF NOT EXISTS 'CLIENT'`);
  }

  // Postgres cannot drop one enum value, so the type is rebuilt. This fails (by design) while any
  // user still has the CLIENT role: remove or convert those users first.
  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "public"."user_role_old" AS ENUM('ADMIN', 'MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR')`,
    );
    await queryRunner.query(
      `ALTER TABLE "users" ALTER COLUMN "role" TYPE "public"."user_role_old" USING "role"::"text"::"public"."user_role_old"`,
    );
    await queryRunner.query(`DROP TYPE "public"."user_role"`);
    await queryRunner.query(`ALTER TYPE "public"."user_role_old" RENAME TO "user_role"`);
  }
}
