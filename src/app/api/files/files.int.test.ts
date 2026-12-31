/**
 * Who may upload and read files, with real sessions: a client reads only files tied to their own
 * client and uploads only payment slips (test database only).
 */
import { randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import type { DataSource } from 'typeorm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@/server/auth/session';
import { createProgressSchema } from '@/lib/validation/site-progress';
import { createProgress } from '@/server/services/site-progress.service';
import { openTestDb } from '@/test/db';
import { addFile } from '@/test/portal-fixture';
import { dropWorkFixture, makeWorkFixture, type WorkFixture } from '@/test/work-fixture';
import type * as StorageModule from '@/server/storage/storage';

const session = vi.hoisted(() => ({ current: null as SessionUser | null }));
vi.mock('@/server/auth/session', () => ({
  getSession: async () => session.current,
  getClientIp: async () => '127.0.0.1',
}));
vi.mock('@/server/db/data-source', () => ({ getDataSource: async () => ds }));
const missing = vi.hoisted(() => ({ current: false }));
vi.mock('@/server/storage/storage', async (importOriginal) => {
  const real = await importOriginal<typeof StorageModule>();
  return {
    ...real,
    storage: () => ({
      get: async () => {
        if (missing.current) throw new real.MissingFileError();
        return Buffer.from('x');
      },
      put: async () => undefined,
      remove: async () => undefined,
    }),
  };
});

let ds: DataSource;
let f: WorkFixture;
const { GET } = await import('./[id]/route');
const { POST } = await import('./route');

const asClient = (u: WorkFixture['userA'], clientId: string): SessionUser => ({
  id: u.id,
  username: u.username,
  fullName: u.actor.fullName,
  email: null,
  role: 'CLIENT',
  mustChangePassword: false,
  sessionId: randomUUID(),
  clientId,
});
const asAdmin = (): SessionUser => ({
  id: f.admin.id,
  username: 'admin',
  fullName: 'Admin',
  email: null,
  role: 'ADMIN',
  mustChangePassword: false,
  sessionId: randomUUID(),
  clientId: null,
});

const read = (id: string) =>
  GET(new Request(`http://localhost/api/files/${id}`), { params: Promise.resolve({ id }) });

beforeAll(async () => {
  ds = await openTestDb();
  f = await makeWorkFixture(ds);
});
afterAll(async () => {
  await dropWorkFixture(ds, f);
  await ds.destroy();
});
beforeEach(() => {
  session.current = null;
});

describe('GET /api/files/[id]', () => {
  it('is 401 without a session', async () => {
    expect((await read(randomUUID())).status).toBe(401);
  });

  it('is a quiet 404 when the record exists but the bytes are gone', async () => {
    const id = await addFile(ds, null, 'EMPLOYEE_NIC');
    f.fileIds.push(id);
    session.current = asAdmin();
    missing.current = true;
    const logged = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect((await read(id)).status).toBe(404);
      // A missing file is a plain "not found", not a read failure worth logging.
      expect(logged).not.toHaveBeenCalled();
    } finally {
      missing.current = false;
      logged.mockRestore();
    }
  });

  it('admin reads any file', async () => {
    const id = await addFile(ds, null, 'EMPLOYEE_NIC');
    f.fileIds.push(id);
    session.current = asAdmin();
    expect((await read(id)).status).toBe(200);
  });

  it("a client reads their own site photo and slips, and gets 404 for others'", async () => {
    const photo = await addFile(ds, null, 'SITE_PHOTO');
    const mine = await addFile(ds, f.userA.id);
    const theirs = await addFile(ds, f.userB.id);
    const nic = await addFile(ds, null, 'EMPLOYEE_NIC');
    f.fileIds.push(photo, mine, theirs, nic);
    await ds.query(`UPDATE sites SET "photoFileIds" = $2 WHERE id = $1`, [f.siteA1, [photo]]);

    session.current = asClient(f.userA, f.clientA);
    expect((await read(photo)).status).toBe(200);
    expect((await read(mine)).status).toBe(200);
    expect((await read(theirs)).status).toBe(404);
    expect((await read(nic)).status).toBe(404);
    expect((await read(randomUUID())).status).toBe(404);

    session.current = asClient(f.userB, f.clientB);
    expect((await read(photo)).status).toBe(404);
    expect((await read(mine)).status).toBe(404);
  });

  it('a client who must change the password reads nothing', async () => {
    const mine = await addFile(ds, f.userA.id);
    f.fileIds.push(mine);
    session.current = { ...asClient(f.userA, f.clientA), mustChangePassword: true };
    expect((await read(mine)).status).toBe(403);
  });
});

describe('POST /api/files', () => {
  const PNG = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082',
    'hex',
  );
  const upload = (purpose: string) => {
    const form = new FormData();
    form.set('file', new File([new Uint8Array(PNG)], 'slip.png', { type: 'image/png' }));
    form.set('purpose', purpose);
    return POST(
      new NextRequest('http://localhost:3000/api/files', {
        method: 'POST',
        body: form,
        headers: { origin: 'http://localhost:3000' },
      }),
      { params: Promise.resolve({}) },
    );
  };

  it('a client may not upload anything but a payment slip', async () => {
    session.current = asClient(f.userA, f.clientA);
    for (const purpose of ['SITE_PHOTO', 'EMPLOYEE_NIC', 'SUPPLIER_BILL', 'EMPLOYEE_PHOTO'])
      expect((await upload(purpose)).status).toBe(403);
  });

  it('a client may upload a payment slip', async () => {
    session.current = asClient(f.userA, f.clientA);
    const res = await upload('PAYMENT_SLIP');
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    f.fileIds.push(id);
  });
});

const asSupervisor = (u: WorkFixture['supervisor1']): SessionUser => ({
  id: u.id,
  username: u.username,
  fullName: u.actor.fullName,
  email: null,
  role: 'SITE_SUPERVISOR',
  mustChangePassword: false,
  sessionId: randomUUID(),
  clientId: null,
});

describe('progress photos', () => {
  const PNG = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082',
    'hex',
  );
  const upload = (purpose: string) => {
    const form = new FormData();
    form.set('file', new File([new Uint8Array(PNG)], 'p.png', { type: 'image/png' }));
    form.set('purpose', purpose);
    return POST(
      new NextRequest('http://localhost:3000/api/files', {
        method: 'POST',
        body: form,
        headers: { origin: 'http://localhost:3000' },
      }),
      { params: Promise.resolve({}) },
    );
  };
  const save = async (siteId: string, photo: string, day: string) =>
    createProgress(
      ds,
      createProgressSchema.parse({
        siteId,
        workDate: day,
        description: 'Work done',
        labourerCount: 2,
        photoFileIds: [photo],
      }),
      f.admin,
    );

  it('a client reads the progress photos of their own site only', async () => {
    const photo = await addFile(ds, f.admin.id, 'PROGRESS_PHOTO');
    const other = await addFile(ds, f.admin.id, 'PROGRESS_PHOTO');
    f.fileIds.push(photo, other);
    await save(f.siteA1, photo, '2026-02-01');
    await save(f.siteB, other, '2026-02-01');
    session.current = asClient(f.userA, f.clientA);
    expect((await read(photo)).status).toBe(200);
    expect((await read(other)).status).toBe(404);
    session.current = asClient(f.userB, f.clientB);
    expect((await read(photo)).status).toBe(404);
    expect((await read(other)).status).toBe(200);
  });

  it('a supervisor reads progress photos of their site and their own fresh uploads, 404 otherwise', async () => {
    const mine = await addFile(ds, f.admin.id, 'PROGRESS_PHOTO');
    const theirs = await addFile(ds, f.admin.id, 'PROGRESS_PHOTO');
    const fresh = await addFile(ds, f.supervisor1.id, 'PROGRESS_PHOTO');
    const strangers = await addFile(ds, f.supervisor2.id, 'PROGRESS_PHOTO');
    const slip = await addFile(ds, f.supervisor1.id, 'PAYMENT_SLIP');
    const nic = await addFile(ds, null, 'EMPLOYEE_NIC');
    f.fileIds.push(mine, theirs, fresh, strangers, slip, nic);
    await save(f.siteA1, mine, '2026-02-02');
    await save(f.siteA2, theirs, '2026-02-02');

    session.current = asSupervisor(f.supervisor1);
    expect((await read(mine)).status).toBe(200);
    expect((await read(fresh)).status).toBe(200);
    for (const id of [theirs, strangers, slip, nic, randomUUID()])
      expect((await read(id)).status, id).toBe(404);
  });

  it('a supervisor with no linked employee, and a manager, read nothing', async () => {
    const photo = await addFile(ds, f.admin.id, 'PROGRESS_PHOTO');
    f.fileIds.push(photo);
    await save(f.siteA1, photo, '2026-02-03');
    session.current = asSupervisor(f.unlinked);
    expect((await read(photo)).status).toBe(404);
    session.current = { ...asSupervisor(f.manager), role: 'MANAGER' };
    expect((await read(photo)).status).toBe(403);
  });

  it('a supervisor uploads progress photos only', async () => {
    session.current = asSupervisor(f.supervisor1);
    const ok = await upload('PROGRESS_PHOTO');
    expect(ok.status).toBe(201);
    f.fileIds.push(((await ok.json()) as { id: string }).id);
    for (const purpose of ['PAYMENT_SLIP', 'SITE_PHOTO', 'EMPLOYEE_NIC', 'EMPLOYEE_PHOTO'])
      expect((await upload(purpose)).status, purpose).toBe(403);
  });

  it('a supervisor with no linked employee, a manager and a client may not upload progress photos', async () => {
    session.current = asSupervisor(f.unlinked);
    expect((await upload('PROGRESS_PHOTO')).status).toBe(403);
    session.current = { ...asSupervisor(f.manager), role: 'MANAGER' };
    expect((await upload('PROGRESS_PHOTO')).status).toBe(403);
    session.current = asClient(f.userA, f.clientA);
    expect((await upload('PROGRESS_PHOTO')).status).toBe(403);
  });

  it('the admin may upload and read progress photos', async () => {
    session.current = asAdmin();
    const res = await upload('PROGRESS_PHOTO');
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    f.fileIds.push(id);
    expect((await read(id)).status).toBe(200);
  });
});

describe('letterhead logo', () => {
  const PNG = Buffer.from(
    '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360000002000001e221bc330000000049454e44ae426082',
    'hex',
  );
  const WEBP = Buffer.concat([
    Buffer.from('RIFF'),
    Buffer.from([0x1a, 0, 0, 0]),
    Buffer.from('WEBPVP8 '),
  ]);
  const PDF = Buffer.from('%PDF-1.4\n%%EOF\n');
  const upload = (bytes: Buffer, name: string) => {
    const form = new FormData();
    form.set('file', new File([new Uint8Array(bytes)], name));
    form.set('purpose', 'LETTERHEAD_LOGO');
    return POST(
      new NextRequest('http://localhost:3000/api/files', {
        method: 'POST',
        body: form,
        headers: { origin: 'http://localhost:3000' },
      }),
      { params: Promise.resolve({}) },
    );
  };

  it('accepts PNG and JPEG, refuses WEBP and PDF with the JPG or PNG message', async () => {
    session.current = asAdmin();
    const ok = await upload(PNG, 'logo.png');
    expect(ok.status).toBe(201);
    f.fileIds.push(((await ok.json()) as { id: string }).id);
    const jpeg = await upload(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]), 'logo.jpg');
    expect(jpeg.status).toBe(201);
    f.fileIds.push(((await jpeg.json()) as { id: string }).id);
    for (const [bytes, name] of [
      [WEBP, 'logo.webp'],
      [PDF, 'logo.pdf'],
    ] as const) {
      const res = await upload(bytes, name);
      expect(res.status, name).toBe(400);
      expect(((await res.json()) as { error: string }).error).toBe('Upload a JPG or PNG image.');
    }
  });

  it('is refused for a client, a supervisor and a manager', async () => {
    session.current = asClient(f.userA, f.clientA);
    expect((await upload(PNG, 'logo.png')).status).toBe(403);
    session.current = asSupervisor(f.supervisor1);
    expect((await upload(PNG, 'logo.png')).status).toBe(403);
    session.current = { ...asSupervisor(f.manager), role: 'MANAGER' };
    expect((await upload(PNG, 'logo.png')).status).toBe(403);
  });
});
