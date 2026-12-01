/**
 * Idempotent seed: safe to run again at any time.
 *  - the first ADMIN user (only if no admin exists yet)
 *  - default employee types (only the ones that are missing)
 */
import { z } from 'zod';
import { hashPassword } from '../src/server/auth/password';
import { DEFAULT_EMPLOYEE_TYPES } from '../src/lib/employees';
import type { DataSource } from 'typeorm';
import { DEFAULT_MACHINE_CATEGORIES } from '../src/lib/machines';
import { DEFAULT_EXPENSE_TYPES } from '../src/lib/site-expenses';
import { DEFAULT_CONTRACT_TYPES, DEFAULT_SITE_WORK_TYPES } from '../src/lib/sites';
import { DEFAULT_MATERIALS, DEFAULT_SUPPLIER_TYPES } from '../src/lib/suppliers';
import {
  ContractType,
  EmployeeType,
  ExpenseType,
  MachineCategory,
  Material,
  SiteWorkType,
  SupplierType,
  User,
} from '../src/server/entities';
import { recordAudit } from '../src/server/services/audit.service';
import { openDataSource } from './_db';

const seedEnv = z.object({
  SEED_ADMIN_USERNAME: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .regex(/^[a-z0-9._-]+$/),
  SEED_ADMIN_EMAIL: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((v) => (v ? v : null))
    .pipe(z.email().nullable()),
  SEED_ADMIN_NAME: z.string().trim().min(2).default('System Administrator'),
  SEED_ADMIN_PASSWORD: z.string().min(10, 'SEED_ADMIN_PASSWORD must be at least 10 characters'),
});

async function seedEmployeeTypes(ds: DataSource): Promise<void> {
  const repo = ds.getRepository(EmployeeType);
  const existing = new Set(
    (await repo.find({ withDeleted: true })).map((t) => t.name.toLowerCase()),
  );
  const missing = DEFAULT_EMPLOYEE_TYPES.filter((n) => !existing.has(n.toLowerCase()));
  if (missing.length) {
    await repo.save(
      missing.map((name) =>
        repo.create({ name, isActive: true, sortOrder: DEFAULT_EMPLOYEE_TYPES.indexOf(name) + 1 }),
      ),
    );
  }
  console.log(
    missing.length
      ? `Added employee types: ${missing.join(', ')}`
      : 'Employee types already present.',
  );
}

async function seedSiteLists(ds: DataSource): Promise<void> {
  const wt = ds.getRepository(SiteWorkType);
  const haveWt = new Set((await wt.find({ withDeleted: true })).map((x) => x.name.toLowerCase()));
  const newWt = DEFAULT_SITE_WORK_TYPES.filter((n) => !haveWt.has(n.toLowerCase()));
  if (newWt.length)
    await wt.save(
      newWt.map((name) =>
        wt.create({ name, isActive: true, sortOrder: DEFAULT_SITE_WORK_TYPES.indexOf(name) + 1 }),
      ),
    );

  const ct = ds.getRepository(ContractType);
  const haveCt = new Set((await ct.find({ withDeleted: true })).map((x) => x.name.toLowerCase()));
  const newCt = DEFAULT_CONTRACT_TYPES.filter((c) => !haveCt.has(c.name.toLowerCase()));
  if (newCt.length) {
    await ct.save(
      newCt.map((c) =>
        ct.create({ ...c, isActive: true, sortOrder: DEFAULT_CONTRACT_TYPES.indexOf(c) + 1 }),
      ),
    );
  }
  console.log(`Site work types added: ${newWt.length}; contract types added: ${newCt.length}.`);
}

async function seedMachineCategories(ds: DataSource): Promise<void> {
  const repo = ds.getRepository(MachineCategory);
  const have = new Set((await repo.find({ withDeleted: true })).map((x) => x.name.toLowerCase()));
  const missing = DEFAULT_MACHINE_CATEGORIES.filter((n) => !have.has(n.toLowerCase()));
  if (missing.length) {
    await repo.save(
      missing.map((name) =>
        repo.create({
          name,
          isActive: true,
          sortOrder: DEFAULT_MACHINE_CATEGORIES.indexOf(name) + 1,
        }),
      ),
    );
  }
  console.log(`Machine categories added: ${missing.length}.`);
}

async function seedSupplierLists(ds: DataSource): Promise<void> {
  const st = ds.getRepository(SupplierType);
  const haveSt = new Set((await st.find({ withDeleted: true })).map((x) => x.name.toLowerCase()));
  const newSt = DEFAULT_SUPPLIER_TYPES.filter((n) => !haveSt.has(n.toLowerCase()));
  if (newSt.length)
    await st.save(
      newSt.map((name) =>
        st.create({ name, isActive: true, sortOrder: DEFAULT_SUPPLIER_TYPES.indexOf(name) + 1 }),
      ),
    );

  const m = ds.getRepository(Material);
  const haveM = new Set((await m.find({ withDeleted: true })).map((x) => x.name.toLowerCase()));
  const newM = DEFAULT_MATERIALS.filter((x) => !haveM.has(x.name.toLowerCase()));
  if (newM.length)
    await m.save(
      newM.map((x) =>
        m.create({ ...x, isActive: true, sortOrder: DEFAULT_MATERIALS.indexOf(x) + 1 }),
      ),
    );
  console.log(`Supplier types added: ${newSt.length}; materials added: ${newM.length}.`);
}

async function seedExpenseTypes(ds: DataSource): Promise<void> {
  const repo = ds.getRepository(ExpenseType);
  const have = new Set((await repo.find({ withDeleted: true })).map((x) => x.name.toLowerCase()));
  const missing = DEFAULT_EXPENSE_TYPES.filter((n) => !have.has(n.toLowerCase()));
  if (missing.length)
    await repo.save(
      missing.map((name) =>
        repo.create({ name, isActive: true, sortOrder: DEFAULT_EXPENSE_TYPES.indexOf(name) + 1 }),
      ),
    );
  console.log(`Expense types added: ${missing.length}.`);
}

async function main(): Promise<void> {
  const ds = await openDataSource();
  try {
    await seedEmployeeTypes(ds);
    await seedSiteLists(ds);
    await seedMachineCategories(ds);
    await seedSupplierLists(ds);
    await seedExpenseTypes(ds);
    const repo = ds.getRepository(User);
    const existing = await repo.count({ where: { role: 'ADMIN' } });
    if (existing > 0) {
      console.log('An ADMIN user already exists; skipping admin seed.');
      return;
    }
    const parsed = seedEnv.safeParse(process.env);
    if (!parsed.success) {
      throw new Error(
        `Set the SEED_ADMIN_* variables in .env:\n${parsed.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`).join('\n')}`,
      );
    }
    const env = parsed.data;
    const passwordHash = await hashPassword(env.SEED_ADMIN_PASSWORD);
    await ds.transaction(async (em) => {
      const user = em.getRepository(User).create({
        username: env.SEED_ADMIN_USERNAME,
        email: env.SEED_ADMIN_EMAIL,
        fullName: env.SEED_ADMIN_NAME,
        role: 'ADMIN',
        passwordHash,
        isActive: true,
        mustChangePassword: true,
      });
      await em.getRepository(User).save(user);
      await recordAudit(em, null, {
        entityType: 'User',
        entityId: user.id,
        action: 'CREATE',
        newValue: { username: user.username, role: user.role, source: 'seed' },
      });
    });
    console.log(
      `Created ADMIN "${env.SEED_ADMIN_USERNAME}". You will be asked to change the password at first sign-in.`,
    );
  } finally {
    await ds.destroy();
  }
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
