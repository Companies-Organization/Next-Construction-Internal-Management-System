/**
 * A client (portal user) must never reach a staff page, action or route, and a site supervisor
 * only the few files listed below. Every guard in `src/app` is read from the source and checked
 * against the policy, so a new page or action with a weak guard fails here.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Role } from '@/lib/auth/roles';
import { isRoleAllowed } from '@/server/auth/policy';

const ROOT = join(process.cwd(), 'src/app');

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}
const rel = (p: string) => relative(ROOT, p).split('\\').join('/');
const files = walk(ROOT).filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$/.test(f));

/** The argument is a whole inline list (it has commas inside) or a name. */
const GUARD = /\b(requirePageRole|requireRole|actorFor)\(\s*(\[[^\]]*\]|[^),]*)/g;
const HAS_GUARD = /\b(requirePageRole|requireRole|actorFor)\(/;

/** The roles a guard call names: a literal list, or a `const NAME = [...]` / ANY_ROLE. */
function rolesOf(source: string, arg: string): string[] | null {
  const a = arg.trim();
  if (a === '') return [];
  if (a === 'ANY_ROLE') return ['ADMIN', 'MANAGER', 'ACCOUNTANT', 'SITE_SUPERVISOR', 'CLIENT'];
  const list = a.startsWith('[')
    ? a
    : (source.match(new RegExp(`const ${a}\\s*(?::[^=]+)?=\\s*(\\[[^\\]]*\\])`))?.[1] ?? null);
  if (list === null) return null;
  return [...list.matchAll(/'([A-Z_]+)'/g)].map((m) => m[1]!);
}

/** Routes and pages that clients may legitimately reach (they name CLIENT or ANY_ROLE). */
const CLIENT_OK = new Set([
  'api/files/route.ts',
  'api/files/[id]/route.ts',
  'api/auth/me/route.ts',
  'api/auth/logout-all/route.ts',
  '(app)/account/password/actions.ts',
]);

describe('every staff guard refuses CLIENT', () => {
  const guarded = files.filter(
    (f) =>
      rel(f).startsWith('(app)/') ||
      (rel(f).startsWith('api/') && HAS_GUARD.test(readFileSync(f, 'utf8'))),
  );

  it('finds the guards', () => {
    expect(guarded.length).toBeGreaterThan(20);
  });

  for (const file of guarded) {
    const name = rel(file);
    if (CLIENT_OK.has(name)) continue;
    const source = readFileSync(file, 'utf8');

    it(`${name} uses a guard that CLIENT fails`, () => {
      const calls = [...source.matchAll(GUARD)];
      const isPage = /\/page\.tsx$/.test(name);
      const isActions = /\/actions\.ts$/.test(name);
      if (isPage || isActions || name.startsWith('api/')) expect(calls.length).toBeGreaterThan(0);
      for (const call of calls) {
        const roles = rolesOf(source, call[2]!);
        expect(roles, `${name}: cannot read roles from "${call[2]}"`).not.toBeNull();
        expect(isRoleAllowed('CLIENT', roles as Role[]), `${name}: ${call[0]}`).toBe(false);
      }
    });

    if (/\/actions\.ts$/.test(name)) {
      it(`${name} checks the role in every exported action`, () => {
        const parts = source.split(/^(?=(?:export )?async function |function |const \w+ = async)/m);
        const body = (p: string) => p.slice(0, 4000);
        const helpers = parts
          .filter((p) => !p.startsWith('export') && HAS_GUARD.test(body(p)))
          .flatMap((p) => /^(?:async )?function (\w+)|^const (\w+)/.exec(p)?.slice(1, 3) ?? [])
          .filter(Boolean);
        const guarded = (p: string) =>
          HAS_GUARD.test(body(p)) || helpers.some((h) => new RegExp(`\\b${h}\\(`).test(body(p)));
        const exported = parts.filter((p) => p.startsWith('export async function'));
        expect(exported.length).toBeGreaterThan(0);
        for (const p of exported) {
          expect(guarded(p), `${name}: ${p.split('\n')[0]}`).toBe(true);
        }
      });
    }
  }

  it('the (app) layout sends a client to the portal before anything else', () => {
    const layout = readFileSync(join(ROOT, '(app)/layout.tsx'), 'utf8');
    expect(layout).toMatch(/role === 'CLIENT'[\s\S]*redirect\('\/portal'\)/);
  });
});

describe('portal guards need a client', () => {
  const portal = files.filter((f) => rel(f).startsWith('(portal)/'));

  it('has portal files', () => {
    expect(portal.length).toBeGreaterThan(3);
  });

  for (const file of portal) {
    const name = rel(file);
    const source = readFileSync(file, 'utf8');
    if (/\/(page|actions)\.tsx?$/.test(name)) {
      it(`${name} calls requirePageClient / requireClient, never a staff guard`, () => {
        expect(source).toMatch(/\b(requirePageClient|requireClient)\(/);
        expect(source).not.toMatch(/\b(requirePageRole|requireRole|actorFor)\(/);
      });
    }
  }
});

/**
 * A SITE_SUPERVISOR may use only: My sites, the plan / progress actions, the account pages,
 * the dashboard (which sends them to My sites) and the file routes. `isRoleAllowed(role, [])`
 * still means "any staff role", so these lists, not the policy, are what keeps a new page shut.
 */
const SUPERVISOR_FILES = [
  '(app)/my-sites/page.tsx',
  '(app)/my-sites/[id]/page.tsx',
  '(app)/site-work/actions.ts',
  'api/files/route.ts',
  'api/files/[id]/route.ts',
];
/** Open to every staff role on purpose (no company data on them). */
const ANY_STAFF_FILES = [
  '(app)/layout.tsx',
  '(app)/dashboard/page.tsx',
  '(app)/account/password/page.tsx',
  '(app)/account/password/actions.ts',
  '(app)/account/sessions/page.tsx',
  '(app)/account/sessions/actions.ts',
  'api/auth/me/route.ts',
  'api/auth/logout-all/route.ts',
];

describe('a site supervisor reaches only My sites and its own actions', () => {
  const guarded = files.filter(
    (f) =>
      rel(f).startsWith('(app)/') ||
      (rel(f).startsWith('api/') && HAS_GUARD.test(readFileSync(f, 'utf8'))),
  );
  const names = new Set(guarded.map(rel));

  it('the allow-lists name files that exist', () => {
    for (const n of [...SUPERVISOR_FILES, ...ANY_STAFF_FILES])
      expect(names.has(n), `${n} is listed but has no guard or does not exist`).toBe(true);
  });

  for (const file of guarded) {
    const name = rel(file);
    if (ANY_STAFF_FILES.includes(name)) continue;
    const source = readFileSync(file, 'utf8');
    const calls = [...source.matchAll(GUARD)];

    if (SUPERVISOR_FILES.includes(name)) {
      it(`${name} names SITE_SUPERVISOR and no other staff role`, () => {
        expect(calls.length).toBeGreaterThan(0);
        for (const call of calls) {
          const roles = rolesOf(source, call[2]!);
          expect(roles, `${name}: cannot read roles from "${call[2]}"`).not.toBeNull();
          expect(roles, `${name}: ${call[0]}`).toContain('SITE_SUPERVISOR');
          expect(isRoleAllowed('SITE_SUPERVISOR', roles as Role[])).toBe(true);
          expect(isRoleAllowed('MANAGER', roles as Role[]), `${name}: MANAGER`).toBe(false);
          expect(isRoleAllowed('ACCOUNTANT', roles as Role[]), `${name}: ACCOUNTANT`).toBe(false);
        }
      });
      continue;
    }

    it(`${name} refuses SITE_SUPERVISOR`, () => {
      for (const call of calls) {
        const roles = rolesOf(source, call[2]!);
        expect(roles, `${name}: cannot read roles from "${call[2]}"`).not.toBeNull();
        expect(isRoleAllowed('SITE_SUPERVISOR', roles as Role[]), `${name}: ${call[0]}`).toBe(
          false,
        );
      }
    });
  }

  it('the shared actions do not include the admin-only plan and progress changes', () => {
    const source = readFileSync(join(ROOT, '(app)/site-work/actions.ts'), 'utf8');
    expect(source).not.toMatch(/\b(create|update|delete)PlanTask|deleteProgress/);
  });

  it('the dashboard sends a supervisor to My sites', () => {
    const page = readFileSync(join(ROOT, '(app)/dashboard/page.tsx'), 'utf8');
    expect(page).toMatch(/role === 'SITE_SUPERVISOR'[\s\S]*redirect\('\/my-sites'\)/);
  });
});
